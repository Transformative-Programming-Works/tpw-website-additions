import { randomUUID } from 'node:crypto';
import { InputError } from './validation.js';

export class SubmissionConflict extends Error {}

// The caller owns the transaction. Used by member submissions and staff approval.
export async function saveReportingSubmission(client, id, document) {
  let org;
  if (document.orgId) {
    org = (await client.query('SELECT id,name FROM organizations WHERE id=$1', [document.orgId])).rows[0];
    if (!org || org.name !== document.organization) throw new InputError('Organization does not match its profile.');
  } else {
    org = (await client.query(
      'INSERT INTO organizations(id,name,profile) VALUES($1,$2,$3) ON CONFLICT (lower(name)) DO UPDATE SET name=organizations.name RETURNING id,name',
      [randomUUID(), document.organization, { synthetic: true }]
    )).rows[0];
  }
  document.orgId = org.id;
  await client.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [org.id]);
  const { quarter, year } = document.reportingPeriod;
  const { rows: existing } = await client.query(
    `SELECT id, org_id, document = $5::jsonb AS unchanged FROM submissions
     WHERE id=$1 OR (org_id=$2 AND reporting_year=$3 AND reporting_quarter=$4)`,
    [id, org.id, year, quarter, document]
  );
  if (existing.some(row => row.id === id && row.org_id === org.id && row.unchanged)) return { id };
  if (existing.length) throw new SubmissionConflict('This report has already been submitted. Contact TPW to request a correction.');
  const inserted = await client.query(
    'INSERT INTO submissions(id,org_id,document) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING', [id, org.id, document]
  );
  if (!inserted.rowCount) throw new SubmissionConflict('This submission ID is already in use.');
  return { id };
}
