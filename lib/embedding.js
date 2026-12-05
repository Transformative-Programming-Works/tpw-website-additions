// Shared route policy: no arbitrary URL redirects and no URL-supplied identity.
export const embedViews = ['log-data', 'overview', 'programs', 'organizations', 'submissions', 'submission-data'];

export function safeEmbedReturnTo(value) {
  if (typeof value !== 'string' || /[\\\x00-\x20]/.test(value)) return null;
  try {
    const url = new URL(value, 'https://tpw.invalid');
    if (url.origin !== 'https://tpw.invalid' || !value.startsWith('/embed/')) return null;
    if (!embedViews.includes(url.pathname.replace(/^\/embed\//, '').replace(/\/$/, ''))) return null;
    // Hashes are not an authentication/organization selector in embedded views.
    return url.pathname + url.search;
  } catch { return null; }
}

export function safeLoginReturnTo(value) {
  if (typeof value === 'string' && value.startsWith('/log-data/')) {
    const embedded = safeEmbedReturnTo(value.replace('/log-data/', '/embed/log-data/'));
    return embedded ? embedded.replace('/embed/log-data/', '/log-data/') : null;
  }
  return safeEmbedReturnTo(value);
}

export function embedHref(href, account) {
  const url = new URL(href, 'https://tpw.invalid');
  const path = url.pathname.replace(/\/$/, '');
  let view;
  if (path === '/log-data') view = 'log-data';
  else if (path === '/team-dashboard') view = 'overview';
  else if (path.startsWith('/team-dashboard/')) view = path.slice('/team-dashboard/'.length);
  else if (path.startsWith('/embed/')) view = path.slice('/embed/'.length);
  if (!embedViews.includes(view)) return null;
  // Keep a deliberate organization selection, but never trust it for authorization.
  const selected = url.searchParams.get('account') || url.hash.slice(1) || account;
  if (selected) url.searchParams.set('account', selected);
  return '/embed/' + view + '/' + url.search;
}
