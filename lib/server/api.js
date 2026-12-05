import { reportingAccess } from './reporting-access.js';
import { organizationsPage, programsPage, submissionsPage, submissionTracking } from './registers.js';
import { loadTpwOverview } from './overview.js';
import { database } from './db.js';
import { InputError, validateSubmission } from './validation.js';
import { PayloadTooLarge, readJson } from './request-json.js';
import { SubmissionConflict, saveReportingSubmission } from './submission-store.js';
import { pendingPublicSubmissions, queuePublicSubmission, reviewPublicSubmission } from './public-submissions.js';
export async function handleApi(req, res) {
  res.setHeader('Cache-Control','no-store');
  const send = (status, body) => { res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(body)); };
  if (process.env.DEMO_MODE !== 'true') return send(503,{error:'The demo API is disabled. Set DEMO_MODE=true for synthetic demo data.'});
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/api/health') {
      await database().query('SELECT 1'); return send(200,{ok:true,database:'postgres',demo:true});
    }
    if (url.pathname === '/api/public-submissions' || url.pathname === '/api/public-submissions-review') {
      if (req.method === 'POST') {
        const headers = new Headers(req.headers);
        if (headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return send(415, { error: 'Send the form as JSON.' });
        const origin = headers.get('origin');
        const expected = process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL).origin : url.origin;
        if ((origin && origin !== expected) || (url.pathname.endsWith('-review') && origin !== expected)) {
          return send(403, { error: 'Invalid request origin.' });
        }
      }
      if (url.pathname === '/api/public-submissions') {
        if (req.method !== 'POST') return send(405, { error: 'This address only accepts new submissions.' });
        const result = await queuePublicSubmission(await readJson(req));
        if (result.status === 429) res.setHeader('Retry-After', '60');
        return send(result.status, result.body);
      }
      const reviewer = await reportingAccess(req.headers);
      if (reviewer.demo) return send(503, { error: 'Authentication is not configured.' });
      if (reviewer.status) return send(reviewer.status, { error: reviewer.error });
      if (!reviewer.staff) return send(403, { error: 'TPW staff access required.' });
      if (req.method === 'GET') return send(200, await pendingPublicSubmissions(url.searchParams));
      if (req.method === 'POST') return send(200, await reviewPublicSubmission(await readJson(req), reviewer.userId));
      return send(405, { error: 'Unsupported review action.' });
    }
    const access = await reportingAccess(req.headers, url.searchParams.get('org'));
    if (access.demo) return send(503, { error: 'Authentication is not configured.' });
    if (access.status) return send(access.status, { error: access.error });
    if (!access.demo) {
      if (req.method === 'GET' && !access.staff) {
        if (!['/api/dashboard', '/api/programs', '/api/submissions'].includes(url.pathname)) {
          return send(403, { error: 'This view is unavailable to organization accounts.' });
        }
        if (url.searchParams.has('org') && url.searchParams.get('org') !== access.orgId) {
          return send(403, { error: 'You can only access your own organization.' });
        }
        const detail = url.searchParams.get('detail');
        if (detail && url.pathname === '/api/submissions') {
          let identity;
          try { identity = JSON.parse(detail); } catch { throw new InputError('Invalid submission reference.'); }
          if (!Array.isArray(identity) || identity[0] !== access.orgId) {
            return send(403, { error: 'You can only access your own organization.' });
          }
        }
        url.searchParams.set('org', access.orgId);
      }
      if (req.method === 'POST' && url.pathname === '/api/submissions' && !access.canSubmit) {
        return send(403, { error: 'Your account cannot submit reports.' });
      }
    }
    if (req.method === 'GET' && url.pathname === '/api/overview') {
      return send(200, await loadTpwOverview(database()));
    }
    if (req.method === 'GET' && url.pathname === '/api/organizations') {
      return send(200, await organizationsPage(database(), url.searchParams));
    }
    if (req.method === 'GET' && url.pathname === '/api/programs') {
      return send(200, await programsPage(database(), url.searchParams));
    }
    if (req.method === 'GET' && url.pathname === '/api/submissions') {
      return send(200, await submissionsPage(database(), url.searchParams));
    }
    if (req.method === 'GET' && url.pathname === '/api/submission-tracking') {
      return send(200, await submissionTracking(database()));
    }
    if (req.method === 'GET' && url.pathname === '/api/dashboard') {
      const id=url.searchParams.get('org');
      const orgRows=await database().query('SELECT id,name,profile FROM organizations WHERE ($1::text IS NULL OR id=$1) ORDER BY name',[id]);
      const orgs=orgRows.rows.map(r=>({...r.profile,id:r.id,name:r.name}));
      if (id && !orgs.length) return send(404,{error:'Organization profile was not found.'});
      const unsupported=await database().query('SELECT 1 FROM submission_requires_location_ui x JOIN submissions s ON s.id=x.submission_id WHERE ($1::text IS NULL OR s.org_id=$1) LIMIT 1',[id]);
      if(unsupported.rowCount) return send(409,{error:'Location-specific reports need the future location-reporting interface. Shared figures have not been substituted.'});
      const rows=await database().query('SELECT id,org_id,document,received_at FROM submission_read_models WHERE ($1::text IS NULL OR org_id=$1) ORDER BY received_at,id',[id]);
      return send(200,{org:id?orgs[0]:null,orgs,submissions:rows.rows.map(r=>({...r.document,id:r.id,orgId:r.org_id,receivedAt:r.received_at}))});
    }
    if (req.method === 'POST' && url.pathname === '/api/submissions') {
      const payload = await readJson(req);
      const { id, submission } = payload || {};
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,150}$/.test(id)) throw new InputError('Invalid submission ID.');
      const document = validateSubmission(submission);
      if (document.orgId !== access.orgId) return send(403, { error: 'You can only submit for your own organization.' });
      const client = await database().connect();
      try {
        await client.query('BEGIN');
        const result = await saveReportingSubmission(client, id, document);
        await client.query('COMMIT');
        return send(200, result);
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    }
    send(404,{error:'API route not found.'});
  } catch(error) {
    if (error instanceof PayloadTooLarge) return send(413, { error: error.message });
    if (error instanceof SubmissionConflict) return send(409, { error: error.message });
    if(error instanceof InputError) return send(400,{error:error.message});
    console.error('API request failed:',error.code || error.name);
    send(503,{error:'Could not access the database. Please try again; your entries are still here.'});
  }
}
