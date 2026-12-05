import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { reportingAccess } from '../../../../lib/server/reporting-access.js';
import { getAuth } from '../../../../lib/server/auth.js';
import { embedParentOrigins } from '../../../../lib/server/embed-config.js';
import { embedViews } from '../../../../lib/embedding.js';
import Login from '../../sign-in/login.jsx';
import LogData from '../../log-data/page.jsx';
import Overview from '../../team-dashboard/overview.jsx';
import Programs from '../../team-dashboard/programs.jsx';
import Organizations from '../../team-dashboard/organizations.jsx';
import Submissions from '../../team-dashboard/submissions.jsx';
import SubmissionHistory from '../../team-dashboard/submission-history.jsx';
import EmbedRuntime from '../embed-runtime.jsx';

export const metadata = { title: 'TPW reporting', robots: { index: false, follow: false } };

export default async function EmbedPage({ params, searchParams }) {
  const { view = [] } = await params;
  if (view.length !== 1 || !embedViews.includes(view[0])) notFound();
  const name = view[0];
  const query = await searchParams;
  const requested = typeof query.account === 'string' ? query.account : null;
  const returnQuery = new URLSearchParams();
  if (requested) returnQuery.set('account', requested);
  if (query.blank === '1') returnQuery.set('blank', '1');
  if (query.prefill === '1') returnQuery.set('prefill', '1');
  const returnTo = '/embed/' + name + '/' + (returnQuery.size ? '?' + returnQuery : '');
  const signInUrl = '/sign-in/?returnTo=' + encodeURIComponent(returnTo);

  let access;
  try {
    // Unlike the legacy standalone demo, embeds never turn missing auth into access.
    access = getAuth() ? await reportingAccess(await headers(), requested) : { status: 503 };
  } catch {
    access = { status: 503 };
  }
  let content;
  if (name === 'log-data') {
    content = <LogData searchParams={searchParams} embedded />;
  } else if (access.status === 401) {
    content = <main className="tpw-embed-access">
      <h1>Sign in to TPW</h1>
      <Login configured returnTo={returnTo} />
      <p>If sign-in does not stay connected here, <a href={signInUrl} target="_blank" rel="noopener noreferrer">sign in in a new tab</a> to use this view there. On TPW’s website, you can return here and check sign-in again.</p>
      <a href={returnTo}>Check sign-in again</a>
    </main>;
  } else if (access.status || (name === 'organizations' && !access.staff)) {
    content = <main className="tpw-embed-access">
      <h1>{access.status === 503 ? 'Reporting is temporarily unavailable' : 'Organization access required'}</h1>
      <p>{access.status === 503 ? 'Please try again later or contact membership@thetpw.org.'
        : name === 'log-data' && !access.status ? 'Ask your organization admin to grant you permission to submit reports.'
        : 'Your account does not have access to this view. Contact your organization admin for help.'}</p>
      <a href={signInUrl} target="_blank" rel="noopener noreferrer">Open TPW sign-in</a>
    </main>;
  } else {
    content = {
      overview: <Overview />,
      programs: <Programs />,
      organizations: <Organizations />,
      submissions: <Submissions />,
      'submission-data': <SubmissionHistory />,
    }[name];
  }
  return <>
    <link rel="stylesheet" href="/assets/team-dashboard.css" />
    <link rel="stylesheet" href="/assets/workspace-signin.css" />
    <link rel="stylesheet" href="/assets/embed.css?v=1" />
    <EmbedRuntime account={access.status ? '' : access.orgId} parentOrigins={embedParentOrigins()}>
      {content}
    </EmbedRuntime>
  </>;
}
