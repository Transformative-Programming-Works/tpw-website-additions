import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { startEmbedFixture } from './embed-fixture.mjs';
import { verifyPublicForms } from './public-forms.mjs';

export async function verifyEmbeds(browser, fixture) {
  const { base, parentBase, deniedBase, pool, users } = fixture;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const frames = () => page.frames().filter(frame => frame.url().startsWith(base + '/embed/'));
  const iframe = index => page.locator('#embed-' + index);
  const noChrome = async frame => {
    assert.equal(await frame.locator('.tpw-header, .tpw-member-nav, .dashboard-sidebar, .tpw-account-drawer').count(), 0);
  };
  async function login(frame, name = 'editor') {
    await frame.getByLabel('Email', { exact: true }).fill(name + '@example.invalid');
    await frame.getByLabel('Password', { exact: true }).fill('Synthetic-password-123');
    const owner = typeof frame.page === 'function' ? frame.page() : frame;
    const responsePromise = owner.waitForResponse(response => /\/api\/auth\/sign-in\/email\/?$/.test(response.url()) && response.status() !== 308);
    await frame.getByRole('button', { name: 'Log in', exact: true }).click();
    const response = await responsePromise;
    if (response.status() === 429) {
      // Keep production throttling enabled; respect Better Auth's retry window.
      await page.waitForTimeout((Number(response.headers()['x-retry-after']) || 10) * 1000 + 100);
      await frame.getByRole('button', { name: 'Log in', exact: true }).click();
    }
  }
  async function assertSize(frame, index) {
    await page.waitForFunction(index => {
      const element = document.querySelector('#embed-' + index);
      return element && Number.parseInt(element.style.height) !== 700;
    }, index);
    // Poll through ResizeObserver, fonts and form-step transitions.
    for (let attempt = 0; attempt < 60; attempt++) {
      const root = await frame.locator('.tpw-embed').evaluate(element => Math.ceil(element.getBoundingClientRect().height));
      const height = await iframe(index).evaluate(element => Math.ceil(element.getBoundingClientRect().height));
      if (Math.abs(root - height) <= 1) return height;
      await page.waitForTimeout(50);
    }
    assert.fail('Parent iframe height did not follow its content');
  }
  try {
    const embedResponse = await context.request.get(base + '/embed/overview/');
    assert.match(embedResponse.headers()['content-security-policy'], new RegExp(parentBase.replaceAll('.', '\\.')));
    assert.equal(embedResponse.headers()['x-frame-options'], undefined, 'no conflicting SAMEORIGIN on embeds');
    assert.match(embedResponse.headers()['cache-control'], /no-store|private/);
    const standaloneResponse = await context.request.get(base + '/sign-in/');
    assert.equal(standaloneResponse.headers()['content-security-policy'], "frame-ancestors 'self';");
    assert.equal((await context.request.get(base + '/embed/members/')).status(), 404);
    assert.equal((await context.request.get(base + '/api/dashboard/?org=org-1')).status(), 401);
    const unavailable = await context.request.get(fixture.unconfiguredBase + '/embed/log-data/?account=org-1');
    assert.match(await unavailable.text(), /Sign in to use previous entries/);
    assert.doesNotMatch(await unavailable.text(), /Development Picker/);
    const unavailableDashboard = await context.request.get(fixture.unconfiguredBase + '/embed/overview/');
    assert.match(await unavailableDashboard.text(), /Reporting is temporarily unavailable/);

    await page.goto(parentBase);
    await page.frameLocator('#embed-0').getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    await page.frameLocator('#embed-1').getByRole('heading', { name: 'Organization and reporting period' }).waitFor();
    let [overview, form] = frames();
    await noChrome(overview);
    await login(overview);
    await overview.getByRole('heading', { name: 'Sample organization 1' }).waitFor();
    assert.equal(page.url(), parentBase + '/', 'sign-in never navigates the parent');
    await assertSize(overview, 0); // Includes full-document navigation after login.
    const cookies = await context.cookies(base);
    const cookie = cookies.find(cookie => cookie.name.endsWith('session_token'));
    assert(cookie?.httpOnly);
    assert.equal(cookie.sameSite, 'Lax');
    assert(cookie.expires > Date.now() / 1000 + 6 * 86400, 'persistent seven-day cookie');
    assert(!cookie.domain.startsWith('.'), 'host-only cookie');

    // Existing views use the verified account even if a caller forges a staff hash.
    await overview.goto(base + '/embed/overview/#tpw');
    await overview.getByRole('heading', { name: 'Sample organization 1' }).waitFor();
    assert.equal(await overview.getByRole('heading', { name: 'Collective overview' }).count(), 0);
    await overview.getByText('Download your data', { exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      overview.getByRole('button', { name: 'Export JSON', exact: true }).click(),
    ]);
    assert.match(download.suggestedFilename(), /org-1\.json$/);
    assert.equal(await download.failure(), null);
    await overview.getByRole('link', { name: /^0 Programs\b/ }).click();
    await overview.waitForURL(base + '/embed/programs/?account=org-1');
    await overview.getByText('No programs have been submitted yet.').waitFor();
    await assertSize(overview, 0);
    await noChrome(overview);

    // The other independently embedded view shares the login session after a reload.
    await form.getByRole('link', { name: 'Sign in to use previous entries' }).click();
    await form.getByRole('heading', { name: 'Reporting period', exact: true }).waitFor();
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      for (const frame of [overview, form]) {
        await noChrome(frame);
        assert(await frame.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal page overflow at ' + width);
      }
      await assertSize(form, 1);
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await form.getByLabel('Add a facility').selectOption('CCI');
    await form.locator('#facility-rows').getByRole('checkbox', { name: 'A Yard', exact: true }).check();
    await form.getByLabel('Program name').fill('Sample embedded program');
    await form.locator('.assignment-row').getByRole('checkbox').first().check();
    await form.locator('.assignment-row').getByRole('checkbox', { name: 'A Yard', exact: true }).check();
    await form.getByLabel('Schedule status').selectOption('Planned');
    await form.getByLabel('Participants enrolled at A Yard', { exact: true }).fill('0');
    await form.getByLabel('Completed at A Yard', { exact: true }).fill('0');
    await form.getByRole('button', { name: 'Done with program' }).click();
    await form.getByRole('button', { name: 'Finish and submit' }).click();
    await form.getByText(/Submitted to TPW. Reference/).waitFor();
    await assertSize(form, 1);
    assert(await form.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await form.goto(form.url());
    await form.getByText(/Submitted to TPW. Reference/).waitFor();
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM submissions')).rows[0].n, 1);
    await form.getByRole('button', { name: 'Start a new submission' }).click();
    await form.waitForURL(base + '/embed/log-data/?account=org-1');
    await form.getByText(/Filled in from your last report/).waitFor();

    assert.equal((await context.request.get(base + '/api/dashboard/?org=org-2')).status(), 403);
    assert.equal((await context.request.get(base + '/api/overview/')).status(), 403);
    assert.equal((await context.request.post(base + '/api/submissions/?org=org-2', { data: {} })).status(), 403);
    const { rows: [record] } = await pool.query('SELECT document FROM submissions LIMIT 1');
    assert.equal((await context.request.post(base + '/api/submissions/?org=org-1', {
      data: { id: 'forged-organization', submission: { ...record.document, orgId: 'org-2', organization: 'Sample organization 2' } },
    })).status(), 403);
    await overview.goto(base + '/embed/overview/?account=org-2');
    await overview.getByRole('heading', { name: 'Organization access required' }).waitFor();
    await overview.goto(base + '/embed/organizations/');
    await overview.getByRole('heading', { name: 'Organization access required' }).waitFor();

    // Same-site top-level sign-in fallback returns only to approved local embed routes.
    await page.goto(base + '/sign-in/?returnTo=' + encodeURIComponent('/embed/programs/?account=org-1'));
    await login(page);
    await page.waitForURL(base + '/embed/programs/?account=org-1');
    await noChrome(page);
    // Renew an aging database session via Better Auth, including its Set-Cookie response.
    await pool.query('UPDATE session SET "expiresAt"=now()+interval \'1 day\', "updatedAt"=now()-interval \'6 days\' WHERE "userId"=$1', [users.editor]);
    const refreshed = await context.request.get(base + '/api/auth/get-session/');
    assert.equal(refreshed.status(), 200);
    assert.match(refreshed.headers()['set-cookie'], /Max-Age=604800/i);

    // Multi-organization selection is still checked against real memberships.
    await pool.query('INSERT INTO member(id,"organizationId","userId",role,"createdAt") VALUES($1,$2,$3,$4,now())', ['editor-second', 'auth-org-2', users.editor, 'member']);
    await page.goto(base + '/embed/overview/?account=org-2');
    await page.getByRole('heading', { name: 'Sample organization 2' }).waitFor();
    assert.equal((await context.request.get(base + '/api/dashboard/?org=org-2')).status(), 200);

    // A read-only member can read dashboards and use public forms, but cannot submit verified reports.
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    await login(page, 'viewer');
    await page.getByRole('heading', { name: 'Organization access required' }).waitFor(); // org-2
    await page.goto(base + '/embed/overview/');
    await page.getByRole('heading', { name: 'Sample organization 1', level: 2 }).waitFor();
    await page.goto(base + '/embed/log-data/');
    await page.getByRole('heading', { name: 'Organization and reporting period' }).waitFor();
    assert.equal(await page.getByLabel('Organization', { exact: true }).inputValue(), '');
    assert.equal((await context.request.post(base + '/api/submissions/?org=org-1', { data: {} })).status(), 403);
    // Expired sessions cannot keep reading even when the iframe URL still has an account.
    await pool.query('UPDATE session SET "expiresAt"=now()-interval \'1 minute\' WHERE "userId"=$1', [users.viewer]);
    assert.equal((await context.request.get(base + '/api/dashboard/?org=org-1')).status(), 401);
    await page.goto(base + '/embed/overview/');
    await page.getByRole('heading', { name: 'Sign in to TPW' }).waitFor();
    await login(page, 'staff');
    await page.getByRole('heading', { name: 'Collective overview' }).waitFor();
    await page.goto(base + '/embed/organizations/');
    await page.getByRole('heading', { name: 'Organizations', exact: true }).waitFor();
    assert.equal((await context.request.get(base + '/api/organizations/')).status(), 200);
    for (const view of ['overview', 'programs', 'organizations', 'submissions', 'submission-data']) {
      await page.goto(base + '/embed/' + view + '/');
      if (view === 'overview') await page.locator('.rac-panel').waitFor();
      else if (view === 'programs') await page.locator('#program-count').filter({ hasText: /^1 of / }).waitFor();
      else if (view === 'organizations') {
        await page.getByRole('button', { name: /View Orgs/ }).click();
        await page.locator('#org-results[aria-busy="false"]').waitFor();
      }
      else if (view === 'submissions') await page.locator('.tracker-result-count').waitFor();
      else await page.locator('#submission-results[aria-busy="false"]').waitFor();
      await page.setViewportSize({ width: 320, height: 800 });
      await noChrome(page);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), view + ' fits a 320px container');
    }

    // Existing standalone routes and navigation remain available.
    await page.goto(base + '/team-dashboard/#tpw');
    await page.getByRole('navigation', { name: 'Main navigation', exact: true }).waitFor();
    await page.getByRole('navigation', { name: 'Member navigation', exact: true }).waitFor();

    // Unapproved ancestors are blocked by the browser, not by hidden UI.
    const blocked = [];
    page.on('console', message => { if (message.type() === 'error') blocked.push(message.text()); });
    await page.goto(deniedBase + '/?views=overview');
    await page.waitForFunction(() => document.querySelector('iframe'));
    for (let attempt = 0; attempt < 30 && !blocked.some(text => text.includes('frame-ancestors')); attempt++) await page.waitForTimeout(100);
    assert(blocked.some(text => text.includes('frame-ancestors')), 'browser rejects an unapproved iframe ancestor');

    // Forged geometry messages from the parent are not messages from the iframe.
    await page.goto(parentBase + '/?views=overview,programs');
    await page.frameLocator('#embed-0').getByRole('heading', { name: 'Collective overview' }).waitFor();
    [overview] = frames();
    const before = await assertSize(overview, 0);
    await page.evaluate(() => window.postMessage({ type: 'tpw:embed:resize', height: 9999 }, location.origin));
    await page.waitForTimeout(100);
    assert.equal(await iframe(0).evaluate(element => Math.ceil(element.getBoundingClientRect().height)), before);
    // A fresh browser context exercises the actual new-tab login link and cookie reuse.
    const fallbackContext = await browser.newContext();
    try {
      const host = await fallbackContext.newPage();
      await host.goto(parentBase + '/?views=overview');
      const signedOut = host.frameLocator('#embed-0');
      const popupPromise = host.waitForEvent('popup');
      await signedOut.getByRole('link', { name: 'sign in in a new tab', exact: true }).click();
      const popup = await popupPromise;
      await login(popup);
      await popup.waitForURL(base + '/embed/overview/');
      await popup.getByRole('heading', { name: 'Sample organization 1', level: 2 }).waitFor();
      await signedOut.getByRole('link', { name: 'Check sign-in again' }).click();
      await signedOut.getByRole('heading', { name: 'Sample organization 1', level: 2 }).waitFor();
    } finally { await fallbackContext.close(); }
    assert.deepEqual(errors, []);
    console.log('PASS: independent iframe forms/dashboards, real persistent auth, permissions, shared submission/export, mobile widths, resizing, expiry, framing policy and standalone navigation.');
  } catch (error) {
    console.error('Embed browser failure at', page.url(), await page.locator('body').innerText());
    throw error;
  } finally { await context.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = await startEmbedFixture();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    await verifyEmbeds(browser, fixture);
    await verifyPublicForms(browser, fixture);
  } finally {
    if (browser) await browser.close();
    await fixture.close();
  }
}
