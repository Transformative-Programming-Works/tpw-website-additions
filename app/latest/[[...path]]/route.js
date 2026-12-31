import { relativePathFrom } from '../../../lib/versions/urls.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  const url = new URL(request.url);
  const rest = relativePathFrom(url.pathname, '/latest');
  return new Response(null, {
    status: 307,
    headers: { Location: (rest === '/' ? '/sign-in/' : rest) + url.search, 'Cache-Control': 'no-store' }
  });
}
