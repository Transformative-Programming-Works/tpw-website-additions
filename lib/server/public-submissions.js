import { database } from './db.js';
import { InputError, validateSubmission } from './validation.js';
import { SubmissionConflict, saveReportingSubmission } from './submission-store.js';

const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export function publicSubmissionDocument(id, submission) {
  if (!uuid(id)) throw new InputError('Invalid submission reference.');
  const valid = validateSubmission(submission);
  // Reconstruct the public contract. Caller-supplied org IDs, receipts, approval
  // flags, program identities and unknown metadata can never establish authority.
  return validateSubmission({
    organization: valid.organization,
    source: 'public-form', schemaVersion: 1, submittedAt: new Date().toISOString(),
    reportingPeriod: { year: valid.reportingPeriod.year, quarter: valid.reportingPeriod.quarter },
    prisons: valid.prisons.map(({ code, name, yards }) => ({ code, name, yards })),
    programs: valid.programs.map((program, index) => ({
      id: 'public-' + id + '-' + index,
      ...Object.fromEntries(['name', 'status', 'startDate', 'endDate', 'courseHours', 'participants', 'participantsCompleted'].map(key => [key, program[key]])),
      assignments: program.assignments.map(({ code, yards }) => ({ code, yards })),
    })),
  });
}

export async function queuePublicSubmission(payload) {
  if (!payload || payload.website) throw new InputError('Could not accept this submission.');
  const { id, submission } = payload;
  const document = publicSubmissionDocument(id, submission);
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    // Shared, database-backed limits work across app instances, without storing IPs.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('tpw-public-submission-queue'))");
    if (!(await client.query('SELECT 1 FROM public_submission_reviews WHERE id=$1', [id])).rowCount) {
      const { rows: [limits] } = await client.query(
        `SELECT count(*) FILTER (WHERE received_at > now()-interval '1 minute')::int AS recent,
          count(*) FILTER (WHERE status='pending')::int AS pending FROM public_submission_reviews`
      );
      if (limits.recent >= 60 || limits.pending >= 1000) {
        await client.query('ROLLBACK');
        return { status: 429, body: { error: 'TPW is receiving many submissions. Your answers are still here; please try again later.' } };
      }
      await client.query('INSERT INTO public_submission_reviews(id,document) VALUES($1,$2)', [id, document]);
    }
    await client.query('COMMIT');
    // Retries disclose neither stored answers nor review state and never overwrite.
    return { status: 202, body: { id, queued: true } };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function pendingPublicSubmissions(query) {
  const page = Math.max(1, Math.min(100000, Number.parseInt(query.get('page'), 10) || 1));
  const db = database();
  const { rows: items } = await db.query(
    "SELECT id,document,received_at AS \"receivedAt\" FROM public_submission_reviews WHERE status='pending' ORDER BY received_at,id LIMIT 20 OFFSET $1",
    [(page - 1) * 20]
  );
  const { rows: [count] } = await db.query("SELECT count(*)::int AS total FROM public_submission_reviews WHERE status='pending'");
  const { rows: organizations } = await db.query('SELECT id,name FROM organizations ORDER BY name,id');
  return { items, organizations, total: count.total, page, pages: Math.max(1, Math.ceil(count.total / 20)) };
}

export async function reviewPublicSubmission(payload, userId) {
  const { id, action, orgId } = payload || {};
  if (!uuid(id) || !['approve', 'reject'].includes(action)) throw new InputError('Choose a submission and review action.');
  const client = await database().connect();
  try {
    await client.query('BEGIN');
    const { rows: [record] } = await client.query('SELECT * FROM public_submission_reviews WHERE id=$1 FOR UPDATE', [id]);
    if (!record) throw new InputError('This submission was not found.');
    if (record.status !== 'pending') {
      if ((action === 'reject' && record.status === 'rejected') ||
          (action === 'approve' && record.status === 'approved' && record.approved_org_id === orgId)) {
        await client.query('COMMIT');
        return { id, status: record.status };
      }
      throw new SubmissionConflict('This submission has already been reviewed.');
    }
    let submissionId = null;
    if (action === 'approve') {
      if (typeof orgId !== 'string' || !orgId) throw new InputError('Choose the verified organization before approving.');
      const { rows: [org] } = await client.query('SELECT id,name FROM organizations WHERE id=$1', [orgId]);
      if (!org) throw new InputError('Choose an existing organization. Create it in Organizations first if needed.');
      const document = validateSubmission({
        ...record.document, orgId: org.id, organization: org.name,
        source: 'public-form-reviewed', publicReviewId: id,
      });
      submissionId = 'public-' + id;
      await saveReportingSubmission(client, submissionId, document);
    }
    const status = action === 'approve' ? 'approved' : 'rejected';
    await client.query(
      'UPDATE public_submission_reviews SET status=$2,reviewed_at=now(),reviewed_by=$3,approved_org_id=$4,approved_submission_id=$5 WHERE id=$1',
      [id, status, userId, action === 'approve' ? orgId : null, submissionId]
    );
    await client.query('COMMIT');
    return { id, status };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
