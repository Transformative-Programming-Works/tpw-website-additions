import { facilities } from './facilities.js';
import { headers } from 'next/headers';
import { reportingAccess } from '../../../lib/server/reporting-access.js';
import Login from '../sign-in/login.jsx';
import Intake from './intake.jsx';

export default async function Page({ searchParams, embedded = false }) {
  const query = await searchParams;
  const wantsPrefill = query.prefill === '1';
  const returnQuery = new URLSearchParams({ prefill: '1' });
  if (typeof query.account === 'string') returnQuery.set('account', query.account);
  const base = embedded ? '/embed/log-data/' : '/log-data/';
  const returnTo = base + '?' + returnQuery;
  let access;
  try { access = await reportingAccess(await headers(), typeof query.account === 'string' ? query.account : null); }
  catch { access = { status: 503 }; }
  const publicSubmission = query.public === '1' || access.demo || access.status || !access.canSubmit;
  if (wantsPrefill && publicSubmission && query.public !== '1') {
    return <><link rel="stylesheet" href="/assets/workspace-log-data.css?v=co-locate-1" /><link rel="stylesheet" href="/assets/workspace-signin.css" />
      <main className="tpw-workspace"><div className="tpw-workspace-content">
        <h1 className="tpw-page-title" id="log-data-access-heading">Use previous entries</h1>
        <section className="log-data-access" aria-labelledby="log-data-access-heading">
          {access.status === 401 ? <Login configured returnTo={returnTo} /> : <p>{access.demo || access.status === 503
            ? 'Sign-in is temporarily unavailable. You can still complete a blank form.'
            : access.status ? 'Your account does not have access to this organization.'
            : 'Ask your organization admin for permission to submit prefilled reports, or send a blank form for TPW review.'}</p>}
          <a href={base + '?public=1'}>Continue without signing in</a>
          {access.status === 401 && embedded && <p><a href={'/sign-in/?returnTo=' + encodeURIComponent(returnTo)} target="_blank" rel="noopener noreferrer">Sign in in a new tab</a></p>}
        </section>
      </div></main></>;
  }
  const account = publicSubmission ? '' : access.orgId;
  return <><link rel="stylesheet" href="/assets/workspace-log-data.css?v=co-locate-1" /><link rel="stylesheet" href="/assets/public-submissions.css?v=1" />
    <Intake key={(publicSubmission ? 'public' : account) + String(query.blank)} facilities={facilities}
      organizationName={publicSubmission ? '' : access.orgName}
      account={account} publicSubmission={Boolean(publicSubmission)} loginHref={returnTo}
      blank={Boolean(publicSubmission) || query.blank === '1'} />
  </>;
}
