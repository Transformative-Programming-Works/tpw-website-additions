import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const document = () => ({
  organization: 'Sample unsigned organization', orgId: 'org-1', approved: true,
  reportingPeriod: { year: 2020, quarter: 1 },
  prisons: [{ code: 'CCI', name: 'Sample facility', yards: ['A Yard'] }],
  programs: [{ id: 'forged-existing-program', name: 'Sample unsigned program', status: 'Planned',
    startDate: '', endDate: '', courseHours: 52, participants: 20, participantsCompleted: 10,
    assignments: [{ code: 'CCI', yards: ['A Yard'] }] }],
});

export async function verifyPublicForms(browser, { base, parentBase, pool, users }) {
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const staff = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await guest.newPage();
  const admin = await staff.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  admin.on('pageerror', error => errors.push(error.message));
  const post = (request, path, data, extra = {}) => request.post(base + path, { data, headers: { Origin: base }, ...extra });
  async function signIn(target, name) {
    await target.getByLabel('Email', { exact: true }).fill(name + '@example.invalid');
    await target.getByLabel('Password', { exact: true }).fill('Synthetic-password-123');
    const responsePromise = target.waitForResponse(response => /\/api\/auth\/sign-in\/email\/?$/.test(response.url()) && response.status() !== 308);
    await target.getByRole('button', { name: 'Log in', exact: true }).click();
    const response = await responsePromise;
    if (response.status() === 429) {
      await target.waitForTimeout((Number(response.headers()['x-retry-after']) || 10) * 1000 + 100);
      await target.getByRole('button', { name: 'Log in', exact: true }).click();
    }
  }
  try {
    for (const path of ['/api/dashboard/', '/api/overview/', '/api/programs/', '/api/organizations/', '/api/submissions/', '/api/submission-tracking/', '/api/public-submissions-review/']) {
      assert.equal((await guest.request.get(base + path)).status(), 401, path + ' requires login');
    }
    assert.equal((await guest.request.get(base + '/api/public-submissions/')).status(), 405);
    assert.equal((await post(guest.request, '/api/submissions/', { id: randomUUID(), submission: document() })).status(), 401);
    await page.goto(parentBase + '/?views=log-data,overview');
    const form = page.frameLocator('#embed-0');
    const dashboard = page.frameLocator('#embed-1');
    await form.getByRole('heading', { name: 'Organization and reporting period' }).waitFor();
    await dashboard.getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    assert.equal(await form.getByLabel('Password', { exact: true }).count(), 0);
    assert.equal(await form.locator('.tpw-header, .tpw-member-nav').count(), 0);
    assert(await form.getByRole('button', { name: 'Finish and submit' }).isDisabled());
    await form.getByLabel('Organization', { exact: true }).fill('Sample public organization claim');
    await form.getByLabel('Add a facility').selectOption('CCI');
    await form.locator('#facility-rows').getByRole('checkbox', { name: 'A Yard', exact: true }).check();
    await form.getByLabel('Program name').fill('Sample public browser program');
    await form.locator('.assignment-row').getByRole('checkbox').first().check();
    await form.locator('.assignment-row').getByRole('checkbox', { name: 'A Yard', exact: true }).check();
    await form.getByLabel('Schedule status').selectOption('Planned');
    await form.getByLabel('Participants enrolled at A Yard', { exact: true }).fill('0');
    await form.getByLabel('Completed at A Yard', { exact: true }).fill('0');
    await form.getByRole('button', { name: 'Done with program' }).click();
    const attemptPromise = page.waitForRequest(request => request.url().endsWith('/api/public-submissions/'));
    const before = (await pool.query('SELECT count(*)::int AS n FROM submissions')).rows[0].n;
    await form.getByRole('button', { name: 'Finish and submit' }).click();
    const attempt = (await attemptPromise).postDataJSON();
    await form.getByText(/Received by TPW for review. Reference/).waitFor();
    assert.equal(attempt.submission.orgId, undefined);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM submissions')).rows[0].n, before);
    const { rows: [pending] } = await pool.query('SELECT * FROM public_submission_reviews WHERE id=$1', [attempt.id]);
    assert.equal(pending.status, 'pending');
    assert.equal(pending.document.orgId, undefined);
    assert.equal(pending.document.approved, undefined);
    // Even an accidental Data API-style grant cannot bypass staff-only review.
    const untrusted = await pool.connect();
    try {
      await untrusted.query('BEGIN');
      await untrusted.query('CREATE ROLE tpw_public_untrusted NOLOGIN');
      await untrusted.query('GRANT USAGE ON SCHEMA public TO tpw_public_untrusted');
      await untrusted.query('GRANT SELECT,INSERT,UPDATE,DELETE ON public_submission_reviews TO tpw_public_untrusted');
      await untrusted.query('SET LOCAL ROLE tpw_public_untrusted');
      assert.equal((await untrusted.query('SELECT count(*)::int AS n FROM public_submission_reviews')).rows[0].n, 0);
      await assert.rejects(untrusted.query('INSERT INTO public_submission_reviews(id,document) VALUES($1,$2)', [randomUUID(), {}]), error => error.code === '42501');
    } finally { await untrusted.query('ROLLBACK'); untrusted.release(); }
    assert.equal((await post(guest.request, '/api/public-submissions/', { ...attempt, submission: { ...attempt.submission, organization: 'Changed claim' } })).status(), 202);
    assert.equal((await pool.query('SELECT document FROM public_submission_reviews WHERE id=$1', [attempt.id])).rows[0].document.organization, 'Sample public organization claim');
    await page.reload();
    await form.getByText(/Received by TPW for review. Reference/).waitFor();
    await dashboard.getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    assert.equal((await guest.request.get(base + '/api/public-submissions-review/')).status(), 401);

    // Public form identity and approval metadata are never accepted as authority.
    const malicious = { id: randomUUID(), submission: document() };
    assert.equal((await post(guest.request, '/api/public-submissions/', malicious)).status(), 202);
    const stored = (await pool.query('SELECT document FROM public_submission_reviews WHERE id=$1', [malicious.id])).rows[0].document;
    assert.equal(stored.orgId, undefined);
    assert.equal(stored.approved, undefined);
    assert.notEqual(stored.programs[0].id, 'forged-existing-program');
    assert.equal((await post(guest.request, '/api/public-submissions/', malicious, { headers: { Origin: 'https://unapproved.invalid' } })).status(), 403);
    assert.equal((await guest.request.post(base + '/api/public-submissions/', { data: '{}', headers: { 'Content-Type': 'text/plain' } })).status(), 415);
    assert.equal((await post(guest.request, '/api/public-submissions/', { ...malicious, website: 'bot-filled' })).status(), 400);
    assert.equal((await guest.request.post(base + '/api/public-submissions/', { data: ' '.repeat(1048577), headers: { 'Content-Type': 'application/json', Origin: base } })).status(), 413);

    // Staff review is private, explicit and visible within the existing Submissions view.
    await admin.goto(base + '/embed/submissions/');
    await admin.getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    await signIn(admin, 'staff');
    await admin.getByRole('heading', { name: 'Public submissions awaiting review' }).waitFor();
    const card = admin.getByRole('article').filter({ has: admin.getByRole('heading', { name: 'Sample public organization claim', exact: true }) });
    await card.waitFor();
    assert(await card.getByRole('button', { name: 'Approve report' }).isDisabled());
    await card.getByText('Review submitted programs and figures', { exact: true }).click();
    await card.getByText('Sample public browser program', { exact: true }).waitFor();
    await card.getByLabel('Verified organization', { exact: true }).selectOption('org-2');
    await card.getByRole('checkbox', { name: 'I verified the organization and figures' }).check();
    assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await card.getByRole('button', { name: 'Approve report' }).click();
    await admin.getByRole('status').filter({ hasText: 'Approved. The report is now included in reporting.' }).waitFor();
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM submissions')).rows[0].n, before + 1);
    const reviewed = (await pool.query('SELECT * FROM public_submission_reviews WHERE id=$1', [attempt.id])).rows[0];
    assert.equal(reviewed.status, 'approved');
    assert.equal(reviewed.reviewed_by, users.staff);
    assert.equal(reviewed.approved_org_id, 'org-2');
    const accepted = (await pool.query('SELECT document FROM submissions WHERE id=$1', [reviewed.approved_submission_id])).rows[0].document;
    assert.equal(accepted.organization, 'Sample organization 2');
    assert.equal(accepted.publicReviewId, attempt.id);
    assert.equal(accepted.source, 'public-form-reviewed');
    assert.equal((await post(staff.request, '/api/public-submissions-review/', { id: attempt.id, action: 'approve', orgId: 'org-2' })).status(), 200);
    assert.equal((await post(staff.request, '/api/public-submissions-review/', { id: attempt.id, action: 'reject' })).status(), 409);
    assert.equal((await staff.request.post(base + '/api/public-submissions-review/', { data: { id: malicious.id, action: 'reject' } })).status(), 403, 'staff reviews require same-origin protection');

    // Existing verified-quarter reports cannot be replaced by approving a public claim.
    const collision = { id: randomUUID(), submission: { ...document(), reportingPeriod: attempt.submission.reportingPeriod } };
    await post(guest.request, '/api/public-submissions/', collision);
    assert.equal((await post(staff.request, '/api/public-submissions-review/', { id: collision.id, action: 'approve', orgId: 'org-2' })).status(), 409);
    assert.equal((await pool.query('SELECT status FROM public_submission_reviews WHERE id=$1', [collision.id])).rows[0].status, 'pending');
    assert.equal((await post(staff.request, '/api/public-submissions-review/', { id: collision.id, action: 'reject' })).status(), 200);
    assert.equal((await post(staff.request, '/api/public-submissions-review/', { id: collision.id, action: 'reject' })).status(), 200);
    const unsignedCard = admin.getByRole('article').filter({ has: admin.getByRole('heading', { name: 'Sample unsigned organization', exact: true }) });
    await unsignedCard.getByRole('button', { name: 'Reject report' }).click();
    await admin.getByRole('status').filter({ hasText: 'Rejected. The report has not been added to reporting.' }).waitFor();
    assert.equal((await pool.query('SELECT status FROM public_submission_reviews WHERE id=$1', [malicious.id])).rows[0].status, 'rejected');
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM submissions')).rows[0].n, before + 1);

    // Members cannot read or act on other organizations' pending public reports.
    await page.goto(base + '/embed/log-data/?prefill=1');
    await page.getByRole('heading', { name: 'Log in', exact: true }).waitFor();
    await signIn(page, 'editor');
    await page.getByRole('heading', { name: 'Reporting period', exact: true }).waitFor();
    await page.getByText(/Filled in from your last report/).waitFor();
    assert.equal((await guest.request.get(base + '/api/public-submissions-review/')).status(), 403);
    assert.equal((await post(guest.request, '/api/public-submissions-review/', { id: malicious.id, action: 'reject' })).status(), 403);
    await page.getByText('Sample embedded program', { exact: true }).first().waitFor();
    // The explicit public link remains blank even for an already signed-in submitter.
    await page.goto(base + '/embed/log-data/?public=1');
    await page.getByText(/Received by TPW for review. Reference/).waitFor();
    await page.getByRole('button', { name: 'Start a new submission' }).click();
    await page.getByRole('heading', { name: 'Organization and reporting period' }).waitFor();
    assert.equal(await page.getByLabel('Organization', { exact: true }).inputValue(), '');
    assert.equal(await page.getByText('Sample embedded program', { exact: true }).count(), 0);

    // Two staff approvals for the same organization/quarter serialize safely.
    const competing = [randomUUID(), randomUUID()];
    for (const id of competing) await post(guest.request, '/api/public-submissions/', { id, submission: { ...document(), reportingPeriod: { year: 2021, quarter: 1 } } });
    const outcomes = await Promise.all(competing.map(id => post(staff.request, '/api/public-submissions-review/', { id, action: 'approve', orgId: 'org-2' })));
    assert.deepEqual(outcomes.map(response => response.status()).sort(), [200, 409]);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM submissions WHERE org_id='org-2' AND reporting_year=2021 AND reporting_quarter=1")).rows[0].n, 1);

    // Cross-site public forms still submit and restart when browser storage is blocked.
    const storageBlocked = await browser.newContext();
    try {
      await storageBlocked.addInitScript(() => {
        for (const method of ['getItem', 'setItem', 'removeItem']) {
          Storage.prototype[method] = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
        }
      });
      const blank = await storageBlocked.newPage();
      blank.on('pageerror', error => errors.push(error.message));
      await blank.goto(base + '/embed/log-data/?public=1');
      await blank.getByLabel('Organization', { exact: true }).fill('Sample storage-blocked organization');
      await blank.getByLabel('Add a facility').selectOption('CCI');
      await blank.locator('#facility-rows').getByRole('checkbox', { name: 'A Yard', exact: true }).check();
      await blank.getByLabel('Program name').fill('Sample storage-blocked program');
      const assignment = blank.locator('.assignment-row');
      await assignment.getByRole('checkbox').first().check();
      await assignment.getByRole('checkbox', { name: 'A Yard', exact: true }).check();
      await blank.getByLabel('Schedule status').selectOption('Planned');
      await blank.getByLabel('Participants enrolled at A Yard', { exact: true }).fill('0');
      await blank.getByLabel('Completed at A Yard', { exact: true }).fill('0');
      await blank.getByRole('button', { name: 'Done with program' }).click();
      await blank.getByRole('button', { name: 'Finish and submit' }).click();
      await blank.getByText(/Received by TPW for review. Reference/).waitFor();
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM public_submission_reviews WHERE document->>'organization'=$1", ['Sample storage-blocked organization'])).rows[0].n, 1);
      await blank.getByRole('button', { name: 'Start a new submission' }).click();
      await blank.getByRole('heading', { name: 'Organization and reporting period' }).waitFor();
      assert.equal(await blank.getByLabel('Organization', { exact: true }).inputValue(), '');
    } finally { await storageBlocked.close(); }

    // Bounded queue/rate safeguards are database-backed; retries remain idempotent.
    await pool.query("INSERT INTO public_submission_reviews(id,document) SELECT gen_random_uuid(),$1::jsonb FROM generate_series(1,60)", [stored]);
    const limited = await post(guest.request, '/api/public-submissions/', { id: randomUUID(), submission: document() });
    assert.equal(limited.status(), 429);
    assert.equal(limited.headers()['retry-after'], '60');
    assert.equal((await post(guest.request, '/api/public-submissions/', malicious)).status(), 202);
    assert.deepEqual(errors, []);
    console.log('PASS: public blank form without login, private dashboards/prefill, quarantine, staff approve/reject, identity stripping, idempotency, conflict/concurrency protection and public-write limits.');
  } finally {
    await guest.close();
    await staff.close();
  }
}
