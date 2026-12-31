import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  LATEST_PATH,
  getLatestVersion,
  getPublicVersions,
  getRegistry,
  getSwitcherVersions,
  getVersion,
  versionHref,
  versionHrefForPath
} from '../../../lib/versions/registry.js';
import { relativePathFrom, withVersionPath } from '../../../lib/versions/urls.js';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const registry = JSON.parse(readFileSync(path.join(root, 'versions/registry.json'), 'utf8'));
const idPattern = /^(\d{4})\.(\d{2})\.(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

test('registry has one current version and a matching latest pointer', () => {
  assert.equal(registry.schemaVersion, 1);
  assert.ok(Array.isArray(registry.versions) && registry.versions.length >= 1);
  const current = registry.versions.filter(version => version.status === 'current');
  assert.equal(current.length, 1);
  assert.equal(current[0].id, registry.latest);
  assert.equal(current[0].delivery, 'current');
  assert.equal(getLatestVersion().id, registry.latest);
});

test('version IDs combine an immutable date and a codename', () => {
  const ids = new Set();
  const codenames = new Set();
  for (const version of registry.versions) {
    const match = idPattern.exec(version.id);
    assert.ok(match, `${version.id} must look like 2026.10.26-codename`);
    assert.equal(version.date, `${match[1]}-${match[2]}-${match[3]}`);
    assert.equal(version.codename, match[4]);
    assert.ok(version.summary);
    assert.equal(version.visibility, 'public');
    assert.equal(version.data, 'synthetic');
    assert.ok(!ids.has(version.id), `duplicate version ${version.id}`);
    assert.ok(!codenames.has(version.codename), `duplicate codename ${version.codename}`);
    ids.add(version.id);
    codenames.add(version.codename);
  }
});

test('source commits and tags are recorded', () => {
  for (const version of registry.versions) {
    assert.match(version.sourceCommit, /^[a-f0-9]{40}$/);
    assert.ok(version.sourceTag.startsWith('version/') || version.sourceTag.startsWith('v'));
    try {
      execFileSync('git', ['cat-file', '-e', `${version.sourceCommit}^{commit}`], { cwd: root, stdio: 'ignore' });
    } catch {
      assert.fail(`commit ${version.sourceCommit} is missing; fetch full git history or use fetch-depth: 0`);
    }
  }
});

test('the latest version uses /latest/ and older versions use their combined ID', () => {
  const latest = getLatestVersion();
  assert.equal(versionHref(latest), LATEST_PATH);
  assert.equal(versionHrefForPath(latest, 'log-data/'), '/latest/log-data/');
  for (const version of registry.versions.filter(item => item.id !== registry.latest)) {
    assert.equal(versionHref(version), `/versions/${version.id}/`);
    assert.equal(versionHrefForPath(version, 'log-data/'), `/versions/${version.id}/log-data/`);
  }
});

test('lookup and switcher data include every public version', () => {
  const versions = getPublicVersions();
  assert.equal(versions.length, registry.versions.length);
  assert.equal(versions[0].id, registry.latest);
  assert.equal(getVersion(registry.latest).id, registry.latest);
  assert.equal(getVersion('missing-version'), undefined);
  const switcher = getSwitcherVersions();
  assert.equal(switcher[0].current, true);
  assert.equal(switcher[0].href, LATEST_PATH);
  assert.ok(switcher.every(item => {
    const version = registry.versions.find(candidate => candidate.id === item.id);
    return version && (version.delivery === 'current' || version.delivery === 'archive' || Boolean(version.deployment?.url));
  }));
  assert.ok(!switcher.some(item => item.id === '2026.11.17-patient-sparrow'));
  assert.equal(getRegistry().repo, registry.repo);
});

test('historical deliveries are explicit and safe', () => {
  for (const version of registry.versions.filter(item => item.id !== registry.latest)) {
    if (version.delivery === 'archive') {
      assert.ok(version.archiveBase.startsWith('/'));
      assert.ok(existsSync(path.join(root, 'public', version.archiveBase, 'index.html')), `${version.id} archive index missing`);
    } else {
      assert.equal(version.delivery, 'deployment');
      assert.ok(version.deployment.project);
      assert.ok(version.deployment.branch.startsWith('version/'));
      assert.ok(version.deployment.alias.endsWith('.vercel.app'));
      if (version.deployment.url) assert.match(version.deployment.url, /^https:\/\//);
    }
  }
});

test('redirect paths keep the deployment host and preserve the rest of the path', () => {
  assert.equal(relativePathFrom('/latest/log-data/', '/latest'), '/log-data/');
  assert.equal(relativePathFrom('/latest', '/latest'), '/');
  assert.equal(relativePathFrom('/versions/2026.11.17-patient-sparrow/log-data/', '/versions/2026.11.17-patient-sparrow'), '/log-data/');
  assert.equal(relativePathFrom('/versions/2026.11.17-patient-sparrow//evil.example', '/versions/2026.11.17-patient-sparrow'), '/evil.example');
  assert.equal(withVersionPath('https://example.vercel.app/', '/log-data/').href, 'https://example.vercel.app/log-data/');
  assert.equal(withVersionPath('https://example.vercel.app/', '//evil.example').href, 'https://example.vercel.app/evil.example');
});

test('the static hackathon archive is synthetic and cannot write to the old Sheet', () => {
  const archive = path.join(root, 'public/versions/paper-heron');
  assert.ok(existsSync(path.join(archive, 'index.html')));
  assert.ok(existsSync(path.join(archive, 'data/demo/dashboard-sample.json')));
  assert.ok(!existsSync(path.join(archive, 'data/tpw-collective-impact.csv')));
  assert.ok(!existsSync(path.join(archive, 'report/TPW-Collective-Impact-Report-2026.pdf')));
  const backend = readFileSync(path.join(archive, 'team-form/backend.js'), 'utf8');
  assert.match(backend, /window\.TPW_BACKEND_URL = ''/);
});

test('the woven-wren reporting prototype is frontend-only', () => {
  const file = path.join(root, 'public/versions/woven-wren/index.html');
  assert.ok(existsSync(file));
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.14-woven-wren/);
  assert.match(html, /href="\/versions\/"/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|https?:\/\//);
});

test('the nimble-newt MVP is frontend-only', () => {
  const file = path.join(root, 'public/versions/nimble-newt/index.html');
  assert.ok(existsSync(file));
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.15-nimble-newt/);
  assert.match(html, /href="\/versions\/"/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|localStorage|https?:\/\//);
});

test('the steady-quail accessibility pass is frontend-only', () => {
  const file = path.join(root, 'public/versions/steady-quail/index.html');
  assert.ok(existsSync(file));
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.17-steady-quail/);
  assert.match(html, /href="\/versions\/"/);
  assert.match(html, /Quarter totals/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|localStorage|https?:\/\//);
});

test('the timely-tern schedule prototype is frontend-only', () => {
  const file = path.join(root, 'public/versions/timely-tern/index.html');
  assert.ok(existsSync(file));
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.24-timely-tern/);
  assert.match(html, /function renderSchedule/);
  assert.match(html, /All offerings by week/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|localStorage|https?:\/\//);
});

test('the edge-egret schedule matrix is frontend-only', () => {
  const file = path.join(root, 'public/versions/edge-egret/index.html');
  assert.ok(existsSync(file));
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.28-edge-egret/);
  assert.match(html, /What a date can mean/);
  assert.match(html, /Cancelled and rescheduled/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|localStorage|https?:\/\//);
});

test('the clear-kestrel examples and report work without storage or external requests', () => {
  const file = path.join(root, 'public/versions/clear-kestrel/index.html');
  const html = readFileSync(file, 'utf8');
  assert.match(html, /2026\.12\.30-clear-kestrel/);
  assert.match(html, /href="#enter"/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|https?:\/\/|<script[^>]+src=/);
});
