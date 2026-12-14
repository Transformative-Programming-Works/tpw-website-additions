import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedHref, safeEmbedReturnTo } from '../../embedding.js';
import { embedParentOrigins } from '../../server/embed-config.js';

test('embed redirects accept only local supported views, not external or ambiguous URLs', () => {
  for (const value of ['https://evil.invalid/embed/overview/', '//evil.invalid/embed/overview/', '/embed/../sign-in/', '/embed/members/', '/embed/overview/extra', '/embed/overview/\\\\evil', '/embed/overview/\n']) {
    assert.equal(safeEmbedReturnTo(value), null, value);
  }
  assert.equal(safeEmbedReturnTo('/embed/log-data/?account=org-1&blank=1#tpw'), '/embed/log-data/?account=org-1&blank=1');
});

test('shared dashboard links stay embedded and preserve filters and organization selection', () => {
  assert.equal(embedHref('/team-dashboard/programs/#org-1', 'org-2'), '/embed/programs/?account=org-1');
  assert.equal(embedHref('/team-dashboard/organizations/?org=org-2#tpw', 'tpw'), '/embed/organizations/?org=org-2&account=tpw');
  assert.equal(embedHref('/log-data/?blank=1', 'org-1'), '/embed/log-data/?blank=1&account=org-1');
  assert.equal(embedHref('/team-dashboard/members/', 'org-1'), null);
});

test('default framing permits the TPW site and its specific Squarespace preview, not other sites', () => {
  const previous = process.env.TPW_EMBED_PARENT_ORIGINS;
  try {
    delete process.env.TPW_EMBED_PARENT_ORIGINS;
    assert.deepEqual(embedParentOrigins(), [
      'https://www.thetpw.org',
      'https://thetpw.org',
      'https://chicory-triceratops-2blp.squarespace.com',
    ]);
  } finally {
    if (previous === undefined) delete process.env.TPW_EMBED_PARENT_ORIGINS;
    else process.env.TPW_EMBED_PARENT_ORIGINS = previous;
  }
});

test('framing allowlist accepts only exact origins, with a local test exception', () => {
  assert.deepEqual(embedParentOrigins('https://www.thetpw.org, https://www.thetpw.org'), ['https://www.thetpw.org']);
  assert.deepEqual(embedParentOrigins(''), []);
  assert.deepEqual(embedParentOrigins('http://127.0.0.1:4877'), ['http://127.0.0.1:4877']);
  for (const value of ['https://*.squarespace.com', 'http://thetpw.org', 'https://thetpw.org/path', 'https://chicory-triceratops-2blp.squarespace.com/config/pages/member-sites/65bc150dafee6775807f6bfe', 'https://name:pass@thetpw.org', 'https://thetpw.org?x=y', "https://thetpw.org;frame-ancestors *"]) {
    assert.throws(() => embedParentOrigins(value), undefined, value);
  }
});
