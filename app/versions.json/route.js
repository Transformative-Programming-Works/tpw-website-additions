import { getPublicVersions, getRegistry, versionHref } from '../../lib/versions/registry.js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const registry = getRegistry();
  const versions = getPublicVersions().map(version => ({
    id: version.id,
    date: version.date,
    codename: version.codename,
    status: version.status,
    current: version.id === registry.latest,
    summary: version.summary,
    sourceCommit: version.sourceCommit,
    sourceTag: version.sourceTag,
    href: versionHref(version)
  }));
  return Response.json({ schemaVersion: registry.schemaVersion, latest: registry.latest, versions }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
    }
  });
}
