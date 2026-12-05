// Isolated integration fixture: new temporary Postgres cluster, real Better Auth,
// synthetic organizations, separate app/parent origins. Never reads .env files.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, appendFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import pg from 'pg';
import { betterAuth } from 'better-auth';

async function freePort() {
  const server = createTcpServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

export async function startEmbedFixture(options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'tpw-embed-'));
  const pgPort = await freePort();
  const appPort = options.appPort || await freePort();
  const parentPort = options.parentPort || await freePort();
  const base = 'http://127.0.0.1:' + appPort;
  const parentBase = 'http://127.0.0.1:' + parentPort;
  const connectionString = 'postgresql://tpw_embed@127.0.0.1:' + pgPort + '/postgres';
  const env = {
    ...process.env,
    DATABASE_URL: connectionString, DATABASE_URL_UNPOOLED: connectionString,
    BETTER_AUTH_SECRET: 'synthetic-embed-test-secret-not-for-real-data-12345',
    BETTER_AUTH_URL: base, DEMO_MODE: 'true',
    TPW_EMBED_PARENT_ORIGINS: parentBase,
    TPW_BOOTSTRAP_STAFF_EMAIL: '', TPW_BOOTSTRAP_STAFF_PASSWORD: '',
  };
  // No inherited deployment identity or bootstrap credentials.
  delete env.VERCEL;
  const run = (command, args) => execFileSync(command, args, { env, encoding: 'utf8', stdio: 'pipe' });
  let app, unconfiguredApp, parent, deniedParent, pool, started = false;
  async function close() {
    for (const child of [app, unconfiguredApp]) if (child) {
      child.kill('SIGTERM');
      await new Promise(resolve => child.exitCode !== null || child.signalCode !== null ? resolve() : child.once('exit', resolve));
    }
    for (const server of [parent, deniedParent]) if (server) await new Promise(resolve => server.close(resolve));
    if (pool) await pool.end();
    if (started) run('pg_ctl', ['-D', join(directory, 'pg'), '-m', 'fast', 'stop']);
    await rm(directory, { recursive: true, force: true });
  }
  try {
    run('initdb', ['-D', join(directory, 'pg'), '-A', 'trust', '-U', 'tpw_embed', '--no-locale']);
    run('pg_ctl', ['-D', join(directory, 'pg'), '-l', join(directory, 'postgres.log'), '-o', '-h 127.0.0.1 -p ' + pgPort + ' -k ' + directory, '-w', 'start']);
    started = true;
    run(process.execPath, ['lib/scripts/neon-migrate.mjs']);
    run(process.execPath, ['lib/scripts/auth-setup.mjs']);
    pool = new pg.Pool({ connectionString });
    const auth = betterAuth({ database: pool, secret: env.BETTER_AUTH_SECRET, baseURL: base, emailAndPassword: { enabled: true, autoSignIn: false } });
    const users = {};
    for (const [name, role] of [['editor', 'admin'], ['viewer', 'member'], ['outsider', 'member'], ['staff', 'staff']]) {
      const { user } = await auth.api.signUpEmail({ body: { email: name + '@example.invalid', name: 'Sample ' + name, password: 'Synthetic-password-123' } });
      users[name] = user.id;
      if (role === 'staff') await pool.query('INSERT INTO tpw_staff(user_id) VALUES($1)', [user.id]);
    }
    for (const number of [1, 2]) {
      await pool.query('INSERT INTO organizations(id,name,profile) VALUES($1,$2,$3)', ['org-' + number, 'Sample organization ' + number, { synthetic: true }]);
      await pool.query('INSERT INTO organization(id,name,slug,"createdAt") VALUES($1,$2,$1,now())', ['auth-org-' + number, 'Sample organization ' + number]);
      await pool.query('INSERT INTO reporting_auth_organizations VALUES($1,$2)', ['org-' + number, 'auth-org-' + number]);
    }
    for (const [name, org, role] of [['editor', 1, 'admin'], ['viewer', 1, 'member'], ['outsider', 2, 'member']]) {
      await pool.query('INSERT INTO member(id,"organizationId","userId",role,"createdAt") VALUES($1,$2,$3,$4,now())',
        ['member-' + name, 'auth-org-' + org, users[name], role]);
    }
    run(process.execPath, ['node_modules/next/dist/bin/next', 'build']);
    app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(appPort)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    app.stdout.on('data', chunk => appendFile(join(directory, 'next.log'), chunk));
    app.stderr.on('data', chunk => appendFile(join(directory, 'next.log'), chunk));
    for (let attempt = 0; ; attempt++) {
      try { if ((await fetch(base + '/sign-in/')).ok) break; } catch {}
      if (attempt > 100 || app.exitCode !== null) throw new Error(await readFile(join(directory, 'next.log'), 'utf8'));
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const unconfiguredPort = await freePort();
    const unconfiguredBase = 'http://127.0.0.1:' + unconfiguredPort;
    unconfiguredApp = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(unconfiguredPort)], {
      env: { ...env, DATABASE_URL: '', BETTER_AUTH_SECRET: '', BETTER_AUTH_URL: '' }, stdio: 'ignore',
    });
    for (let attempt = 0; ; attempt++) {
      try { if ((await fetch(unconfiguredBase + '/sign-in/')).ok) break; } catch {}
      if (attempt > 100 || unconfiguredApp.exitCode !== null) throw new Error('Unconfigured test app did not start.');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const parentHandler = (req, res) => {
      const query = new URL(req.url, parentBase).searchParams;
      const views = (query.get('views') || 'overview,log-data').split(',').filter(view => /^[a-z-]+$/.test(view));
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synthetic Squarespace host</title><style>body{margin:0}iframe{display:block;width:100%;height:700px;border:0}</style><h1>Sample website — synthetic data only</h1>' +
        views.map((view, index) => '<iframe data-tpw-embed id="embed-' + index + '" title="TPW ' + view + '" src="' + base + '/embed/' + view + '/"></iframe>').join('') +
        '<script src="' + base + '/embed.js"></script></html>');
    };
    parent = createServer(parentHandler);
    await new Promise(resolve => parent.listen(parentPort, '127.0.0.1', resolve));
    deniedParent = createServer(parentHandler);
    await new Promise(resolve => deniedParent.listen(0, '127.0.0.1', resolve));
    return { base, unconfiguredBase, parentBase, deniedBase: 'http://127.0.0.1:' + deniedParent.address().port, pool, users, directory, close };
  } catch (error) {
    await close();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = await startEmbedFixture({
    appPort: Number(process.env.TPW_FIXTURE_APP_PORT),
    parentPort: Number(process.env.TPW_FIXTURE_PARENT_PORT),
  });
  console.log(JSON.stringify({ base: fixture.base, unconfiguredBase: fixture.unconfiguredBase, parentBase: fixture.parentBase, deniedBase: fixture.deniedBase, directory: fixture.directory }));
  console.log('Synthetic logins: editor/viewer/outsider/staff@example.invalid; password Synthetic-password-123');
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, async () => { await fixture.close(); process.exit(); });
}
