import { getVersion } from '../../../../lib/versions/registry.js';
import { relativePathFrom, withVersionPath } from '../../../../lib/versions/urls.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function messagePage(status, title, body) {
  return new Response(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<body style="margin:0;background:#f5f8f4;color:#214c30;font:16px/1.5 system-ui,sans-serif">
<main style="max-width:40rem;margin:12vh auto;padding:0 24px">
<p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase">TPW prototype versions</p>
<h1 style="font-size:clamp(1.8rem,4vw,2.8rem);line-height:1.1">${escapeHtml(title)}</h1>
<p>${escapeHtml(body)}</p>
<p><a href="/versions/" style="color:#157a45">Prototype gallery</a></p>
</main>
</body>
</html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export async function GET(request, { params }) {
  const { version: id } = await params;
  const version = getVersion(id);
  if (!version) {
    return messagePage(404, 'Unknown version', 'That prototype version does not exist or is not public.');
  }

  const url = new URL(request.url);
  const rest = relativePathFrom(url.pathname, '/versions/' + id);

  if (version.delivery === 'current') {
    return new Response(null, {
      status: 307,
      headers: { Location: (rest === '/' ? '/sign-in/' : rest) + url.search, 'Cache-Control': 'no-store' }
    });
  }

  if (version.delivery === 'archive') {
    return new Response(null, {
      status: 307,
      headers: {
        Location: version.archiveBase.replace(/\/$/, '') + rest + url.search,
        'Cache-Control': 'no-store'
      }
    });
  }

  const deploymentUrl = version.deployment?.url;
  if (!deploymentUrl) {
    return messagePage(
      503,
      'This version is not deployed yet',
      `${version.id} is preserved at commit ${version.sourceCommit.slice(0, 7)}. Run npm run version:deploy -- --id ${version.id} to connect its Vercel deployment.`
    );
  }

  let destination;
  try {
    destination = withVersionPath(deploymentUrl, rest);
  } catch {
    return messagePage(503, 'This version is unavailable', 'The saved deployment address for this version is not valid.');
  }
  destination.search = url.search;
  return new Response(null, {
    status: 307,
    headers: { Location: destination.href, 'Cache-Control': 'no-store' }
  });
}
