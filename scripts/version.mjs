#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versionHref } from '../lib/versions/registry.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const registryPath = path.join(root, 'versions/registry.json');
const args = process.argv.slice(2);
const command = args.shift() || 'list';

const adjectives = [
  'bright', 'brisk', 'calm', 'careful', 'clear', 'clever', 'dense', 'eager',
  'fair', 'gentle', 'happy', 'honest', 'kind', 'light', 'lively', 'patient',
  'plain', 'quiet', 'rapid', 'ready', 'sharp', 'simple', 'steady', 'swift',
  'tidy', 'warm', 'wise', 'young'
];
const animals = [
  'badger', 'bear', 'beaver', 'bison', 'crane', 'deer', 'dolphin', 'eagle',
  'egret', 'falcon', 'ferret', 'finch', 'fox', 'heron', 'harbor', 'ibis',
  'lark', 'lemur', 'lion', 'marmot', 'marten', 'moth', 'otter', 'owl',
  'panda', 'raven', 'sparrow', 'swan', 'tern', 'tiger', 'wolf', 'wren'
];

function readRegistry() {
  return JSON.parse(readFileSync(registryPath, 'utf8'));
}

function writeRegistry(registry) {
  writeFileSync(registryPath, JSON.stringify(registry, null, 2) + '\n');
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function option(name, fallback = null) {
  const index = args.indexOf('--' + name);
  if (index === -1) return fallback;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : true;
}

function flag(name) {
  return args.includes('--' + name);
}

function positional() {
  return args.filter((value, index) => !value.startsWith('--') && !(index > 0 && !args[index - 1].startsWith('--')));
}

function git(...gitArgs) {
  return execFileSync('git', gitArgs, { cwd: root, encoding: 'utf8' }).trim();
}

function commitExists(commit) {
  try {
    git('cat-file', '-e', `${commit}^{commit}`);
    return true;
  } catch {
    return false;
  }
}

function shortCommit(commit) {
  return commit.slice(0, 7);
}

function generateCodename(commit, date, versions) {
  const digest = createHash('sha256').update(`${commit}:${date}`).digest();
  for (let offset = 0; offset < 256; offset++) {
    const codename = `${adjectives[(digest[0] + offset) % adjectives.length]}-${animals[(digest[1] + offset) % animals.length]}`;
    if (!versions.some(version => version.codename === codename)) return codename;
  }
  fail('Could not generate a unique codename. Pass --codename.');
}

function validate(registry, { requireTags = false } = {}) {
  const errors = [];
  const ids = new Set();
  const codenames = new Set();

  if (registry.schemaVersion !== 1) errors.push('schemaVersion must be 1.');
  if (!registry.repo?.startsWith('https://')) errors.push('repo must be an HTTPS URL.');
  if (!Array.isArray(registry.versions) || !registry.versions.length) errors.push('versions must be a non-empty array.');

  const versions = registry.versions || [];
  const latest = versions.find(version => version.id === registry.latest);
  if (!latest) errors.push(`latest "${registry.latest}" is not in versions.`);
  if (versions.filter(version => version.status === 'current').length !== 1) errors.push('Exactly one version must have status "current".');
  if (latest && latest.status !== 'current') errors.push('The latest version must have status "current".');

  for (const version of versions) {
    const idMatch = /^(\d{4})\.(\d{2})\.(\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(version.id || '');
    if (!idMatch) {
      errors.push(`${version.id || '(missing id)'}: id must look like 2026.10.26-codename.`);
    } else {
      const [, year, month, day, codename] = idMatch;
      const date = `${year}-${month}-${day}`;
      if (version.date !== date) errors.push(`${version.id}: date must be ${date}.`);
      if (version.codename !== codename) errors.push(`${version.id}: codename must be ${codename}.`);
    }
    if (ids.has(version.id)) errors.push(`${version.id}: duplicate id.`);
    ids.add(version.id);
    if (codenames.has(version.codename)) errors.push(`${version.id}: duplicate codename.`);
    codenames.add(version.codename);

    if (!/^[a-f0-9]{40}$/.test(version.sourceCommit || '')) errors.push(`${version.id}: sourceCommit must be a full 40-character SHA.`);
    else if (!commitExists(version.sourceCommit)) errors.push(`${version.id}: sourceCommit ${version.sourceCommit} does not exist in this repo.`);
    if (!version.sourceTag) errors.push(`${version.id}: sourceTag is required.`);
    if (!['public'].includes(version.visibility)) errors.push(`${version.id}: visibility must be "public".`);
    if (version.data !== 'synthetic') errors.push(`${version.id}: data must be "synthetic" in this prototype registry.`);
    if (!version.summary) errors.push(`${version.id}: summary is required.`);

    if (!['current', 'published'].includes(version.status)) errors.push(`${version.id}: status must be current or published.`);
    if (!['current', 'deployment', 'archive'].includes(version.delivery)) errors.push(`${version.id}: invalid delivery.`);
    if (version.id === registry.latest && version.delivery !== 'current') errors.push(`${version.id}: the latest version must use delivery "current".`);
    if (version.id !== registry.latest && version.delivery === 'current') errors.push(`${version.id}: only the latest version may use delivery "current".`);

    if (version.delivery === 'archive') {
      if (!version.archiveBase?.startsWith('/')) errors.push(`${version.id}: archiveBase must start with "/".`);
      const archiveIndex = version.archiveBase ? path.join(root, 'public', version.archiveBase, 'index.html') : '';
      if (archiveIndex && !existsSync(archiveIndex)) errors.push(`${version.id}: archive index is missing at public${version.archiveBase}/index.html.`);
    }

    if (version.delivery === 'deployment') {
      if (!version.deployment?.project) errors.push(`${version.id}: deployment.project is required.`);
      if (version.deployment?.branch && !version.deployment.branch.startsWith('version/')) errors.push(`${version.id}: deployment.branch must start with "version/".`);
      if (version.deployment?.url && !/^https:\/\//.test(version.deployment.url)) errors.push(`${version.id}: deployment.url must be HTTPS or null.`);
      if (version.deployment?.alias && !/^[a-z0-9.-]+\.vercel\.app$/.test(version.deployment.alias)) errors.push(`${version.id}: deployment.alias must be a vercel.app hostname.`);
    }

    if (requireTags) {
      try {
        const tagCommit = git('rev-parse', '--verify', `refs/tags/${version.sourceTag}^{commit}`);
        if (tagCommit !== version.sourceCommit) errors.push(`${version.id}: ${version.sourceTag} points to ${shortCommit(tagCommit)}, not ${shortCommit(version.sourceCommit)}.`);
      } catch {
        errors.push(`${version.id}: tag ${version.sourceTag} does not exist.`);
      }
    }
  }

  if (errors.length) {
    for (const error of errors) console.error('ERROR ' + error);
    process.exit(1);
  }
  console.log(`OK ${versions.length} versions; latest is ${registry.latest}.` + (requireTags ? ' Tags match.' : ''));
}

function list() {
  const registry = readRegistry();
  const widths = [28, 10, 8, 20];
  console.log('ID'.padEnd(widths[0]) + 'STATUS'.padEnd(widths[1]) + 'COMMIT'.padEnd(widths[2]) + 'URL');
  for (const version of registry.versions) {
    console.log(
      version.id.padEnd(widths[0]) +
      version.status.padEnd(widths[1]) +
      shortCommit(version.sourceCommit).padEnd(widths[2]) +
      versionHref(version)
    );
  }
}

function newVersion() {
  const registry = readRegistry();
  const date = String(option('date', new Date().toISOString().slice(0, 10)));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('--date must be YYYY-MM-DD.');
  const commit = git('rev-parse', String(option('commit', 'HEAD')));
  if (!commitExists(commit)) fail(`Commit ${commit} does not exist.`);
  let codename = option('codename');
  if (codename === true) fail('--codename needs a value.');
  if (!codename) codename = generateCodename(commit, date, registry.versions);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(codename)) fail('--codename must be lowercase words separated by hyphens.');
  if (registry.versions.some(version => version.codename === codename)) fail(`Codename ${codename} is already used.`);

  const id = `${date.replaceAll('-', '.')}-${codename}`;
  if (registry.versions.some(version => version.id === id)) fail(`Version ${id} already exists.`);
  const makeLatest = flag('latest') || registry.versions.length === 0;
  const delivery = makeLatest ? 'current' : String(option('delivery', 'deployment'));
  if (!makeLatest && !['deployment', 'archive'].includes(delivery)) fail('--delivery must be deployment or archive.');
  if (delivery === 'archive' && !existsSync(path.join(root, 'public/versions', codename, 'index.html'))) {
    fail(`Create public/versions/${codename}/index.html before registering this mockup.`);
  }
  const summary = String(option('summary', 'Prototype version.'));
  const project = String(option('project', 'tpw-dashboard'));
  const alias = String(option('alias', `tpw-dashboard-${codename}.vercel.app`));

  const version = {
    id,
    date,
    codename,
    status: makeLatest ? 'current' : 'published',
    visibility: 'public',
    data: 'synthetic',
    sourceCommit: commit,
    sourceTag: `version/${id}`,
    summary,
    delivery,
    ...(delivery === 'deployment' ? { deployment: { project, branch: `version/${id}`, alias, url: null } } : {}),
    ...(delivery === 'archive' ? { archiveBase: `/versions/${codename}` } : {})
  };

  if (makeLatest) {
    for (const existing of registry.versions) {
      if (existing.status === 'current') {
        existing.status = 'published';
        if (existing.delivery === 'current') {
          existing.delivery = 'deployment';
          existing.deployment ??= {
            project,
            branch: `version/${existing.id}`,
            alias: `tpw-dashboard-${existing.codename}.vercel.app`,
            url: null
          };
        }
      }
    }
    registry.latest = id;
  }
  registry.versions.unshift(version);
  writeRegistry(registry);

  if (flag('tag')) {
    git('tag', '-a', version.sourceTag, '-m', `TPW prototype ${id}`, commit);
    console.log(`Tagged ${version.sourceTag} at ${shortCommit(commit)}.`);
  }
  console.log(`Added ${id} at ${shortCommit(commit)}.`);
  if (delivery === 'archive') console.log(`After deployment: ${versionHref(version)}`);
  console.log(`Review versions/registry.json, then run: npm run version:check`);
}

function run(commandName, commandArgs, options) {
  return execFileSync(commandName, commandArgs, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    ...options
  });
}

function link() {
  const query = option('id') || positional()[0];
  const url = option('url');
  if (!query || !url || url === true) fail('Usage: npm run version:link -- --id 2026.11.17-patient-sparrow --url https://...');
  if (!/^https:\/\//.test(url)) fail('--url must be an HTTPS address.');
  const registry = readRegistry();
  const version = registry.versions.find(item => item.id === query || item.codename === query);
  if (!version) fail(`Unknown version ${query}.`);
  if (version.delivery !== 'deployment') fail(`${version.id} does not use a Vercel deployment.`);
  version.deployment = {
    ...version.deployment,
    url: url.endsWith('/') ? url : url + '/',
    linkedAt: new Date().toISOString()
  };
  writeRegistry(registry);
  console.log(`Updated ${version.id} to ${version.deployment.url}`);
  console.log('Review versions/registry.json and commit it.');
}

function deploy() {
  const query = option('id') || positional()[0];
  if (!query) fail('Usage: npm run version:deploy -- --id 2026.11.17-patient-sparrow');
  const registry = readRegistry();
  const version = registry.versions.find(item => item.id === query || item.codename === query);
  if (!version) fail(`Unknown version ${query}.`);
  if (version.delivery === 'current') fail(`${version.id} is the current version; it deploys from main.`);
  if (version.delivery === 'archive') fail(`${version.id} is served from public/ and does not need a Vercel deployment.`);
  if (version.deployment?.url && !flag('force')) {
    console.log(`${version.id} already points to ${version.deployment.url}. Use --force to deploy again.`);
    return;
  }
  if (!commitExists(version.sourceCommit)) fail(`Source commit ${version.sourceCommit} is missing.`);

  const project = String(option('project', version.deployment?.project || 'tpw-dashboard'));
  const scope = option('scope') || process.env.VERCEL_SCOPE;
  const token = process.env.VERCEL_TOKEN;
  const alias = String(option('alias', version.deployment?.alias || `tpw-dashboard-${version.codename}.vercel.app`));
  const dryRun = flag('dry-run');
  const work = mkdtempSync(path.join(tmpdir(), 'tpw-version-'));
  const source = path.join(work, 'source');
  const tar = path.join(work, 'source.tar');
  const baseArgs = ['--yes', 'vercel@latest', 'deploy', '--prod', '--skip-domain', '--yes', '--archive=tgz', '--project', project, '--no-color',
    '--meta', 'githubDeployment=1', '--meta', `githubCommitSha=${version.sourceCommit}`, '--meta', `githubCommitRef=${version.sourceTag}`];
  if (scope) baseArgs.push('--scope', String(scope));
  if (token) baseArgs.push('--token', token);

  try {
    run('git', ['archive', '--format=tar', '--output', tar, version.sourceCommit], { cwd: root });
    mkdirSync(source, { recursive: true });
    run('tar', ['-xf', tar, '-C', source]);
    console.log(`Prepared ${version.id} from ${shortCommit(version.sourceCommit)} in ${source}`);
    if (dryRun) {
      console.log('Would run: npx ' + baseArgs.join(' '));
      console.log(`Would alias the deployment to ${alias}.`);
      return;
    }

    const output = run('npx', baseArgs, { cwd: source });
    const urls = output.match(/https:\/\/[^\s]+\.vercel\.app/g) || [];
    const deploymentUrl = urls.at(-1);
    if (!deploymentUrl) fail('Could not read the deployment URL from the Vercel output.');

    let finalUrl = deploymentUrl;
    if (!flag('no-alias')) {
      try {
        const aliasArgs = ['--yes', 'vercel@latest', 'alias', 'set', deploymentUrl, alias, '--no-color'];
        if (scope) aliasArgs.push('--scope', String(scope));
        if (token) aliasArgs.push('--token', token);
        run('npx', aliasArgs, { cwd: source });
        finalUrl = `https://${alias}/`;
        console.log(`Aliased ${alias}.`);
      } catch {
        console.warn(`Could not assign ${alias}; keeping the deployment URL.`);
      }
    }

    version.deployment = {
      ...version.deployment,
      project,
      alias,
      deploymentUrl,
      url: finalUrl.endsWith('/') ? finalUrl : finalUrl + '/',
      deployedAt: new Date().toISOString()
    };
    writeRegistry(registry);
    console.log(`Updated ${version.id} to ${version.deployment.url}`);
    console.log('Review versions/registry.json and commit it.');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function help() {
  console.log(`Usage: node scripts/version.mjs <command> [options]

  list                         Show published versions.
  check [--tags]               Validate the registry; --tags also checks Git tags.
  new --codename quiet-otter   Add a version. Options: --date, --commit, --summary,
                               --delivery deployment|archive, --project, --alias, --latest, --tag.
  link --id <id> --url <url>   Save a Vercel preview/branch URL for a version.
  deploy --id <id>             Deploy a tagged commit and save its Vercel URL.
                               Options: --project, --scope, --alias, --dry-run, --force, --no-alias.

The current app uses /latest/. Gallery entries use /versions/date-codename/.`);
}

try {
  switch (command) {
    case 'list': list(); break;
    case 'check': validate(readRegistry(), { requireTags: flag('tags') }); break;
    case 'new': newVersion(); break;
    case 'link': link(); break;
    case 'deploy': deploy(); break;
    case 'help':
    case '--help':
    case '-h': help(); break;
    default: help(); fail(`Unknown command: ${command}`);
  }
} catch (error) {
  fail(error?.message || String(error));
}
