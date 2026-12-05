import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicSubmissionDocument } from '../../server/public-submissions.js';
import { safeLoginReturnTo } from '../../embedding.js';
import { Readable } from 'node:stream';
import { readJson, PayloadTooLarge } from '../../server/request-json.js';

const id = '12345678-1234-4234-8234-123456789abc';
export const fixture = () => ({
  organization: 'Sample organization 1', orgId: 'org-1', approved: true,
  source: 'trusted', reportingPeriod: { year: 2026, quarter: 4 },
  prisons: [{ code: 'CCI', name: 'Sample facility', yards: ['A Yard'] }],
  programs: [{
    id: 'existing-program', name: 'Sample public program', status: 'Planned',
    startDate: '', endDate: '', courseHours: 52, participants: 20, participantsCompleted: 10,
    assignments: [{ code: 'CCI', yards: ['A Yard'] }],
  }],
});

test('public input cannot assign an organization, approval state or existing program identity', () => {
  const document = publicSubmissionDocument(id, fixture());
  assert.equal(document.orgId, undefined);
  assert.equal(document.approved, undefined);
  assert.equal(document.source, 'public-form');
  assert.equal(document.programs[0].id, 'public-' + id + '-0');
  assert.equal(document.totals.participants, 20);
  assert.throws(() => publicSubmissionDocument('guessable', fixture()), /reference/);
  const invalid = fixture();
  invalid.programs[0].participantsCompleted = 21;
  assert.throws(() => publicSubmissionDocument(id, invalid), /cannot exceed/);
});

test('login redirects support standalone prefill without allowing an external destination', () => {
  assert.equal(safeLoginReturnTo('/log-data/?prefill=1'), '/log-data/?prefill=1');
  assert.equal(safeLoginReturnTo('/embed/log-data/?prefill=1'), '/embed/log-data/?prefill=1');
  for (const value of ['//evil.invalid/log-data/', '/log-data/../api/', '/log-data/anything', 'https://evil.invalid/log-data/']) {
    assert.equal(safeLoginReturnTo(value), null);
  }
});

test('request body parsing rejects malformed and oversized input', async () => {
  assert.deepEqual(await readJson(Readable.from(['{"id":', '"sample"}'])), { id: 'sample' });
  const unicode = Buffer.from('{"name":"Sample café"}');
  const split = unicode.indexOf(Buffer.from('é')) + 1;
  assert.deepEqual(await readJson(Readable.from([unicode.subarray(0, split), unicode.subarray(split)])), { name: 'Sample café' });
  await assert.rejects(readJson(Readable.from(['{'])), /Invalid JSON/);
  await assert.rejects(readJson(Readable.from([' '.repeat(1048577)])), PayloadTooLarge);
});
