import Link from 'next/link';
import { getPublicVersions, getRegistry, isVersionLive, shortCommit, versionHref } from '../../../lib/versions/registry.js';

export const metadata = {
  title: 'Prototype versions — TPW',
  robots: { index: false, follow: false }
};

function statusLabel(version) {
  if (version.id === getRegistry().latest) return 'Current';
  if (version.delivery === 'archive') return 'Static archive';
  if (!version.deployment?.url) return 'Source only';
  return 'Published';
}

export default function VersionsPage() {
  const registry = getRegistry();
  const versions = getPublicVersions();

  return <main className="dashboard-layout choosing-account">
    <link rel="stylesheet" href="/assets/versions.css" />
    <div className="workspace-content">
      <section className="dashboard-heading">
        <div className="shell">
          <p className="versions-kicker">TPW prototype versions</p>
          <h1>Versions</h1>
          <p>Share one link per prototype. The latest link always opens the current app; older links stay pinned to their source commit.</p>
        </div>
      </section>

      <div className="shell versions-shell">
        <div className="versions-current">
          {versions.filter(version => version.id === registry.latest).map(version => <VersionCard key={version.id} version={version} repo={registry.repo} current />)}
        </div>

        <section aria-labelledby="earlier-versions-heading">
          <h2 id="earlier-versions-heading">Earlier versions</h2>
          <div className="versions-grid">
            {versions.filter(version => version.id !== registry.latest).map(version => <VersionCard key={version.id} version={version} repo={registry.repo} />)}
          </div>
        </section>

        <p className="versions-note">All versions on this page use synthetic demo data. Dates are part of the permanent version ID; commit hashes are shown for reference.</p>
      </div>
    </div>
  </main>;
}

function VersionCard({ version, repo, current = false }) {
  const detail = version.delivery === 'current'
    ? 'Current production app. /latest/ always opens the newest published version.'
    : version.delivery === 'archive'
      ? 'Served as an immutable static snapshot in this deployment.'
      : version.deployment?.url
        ? 'Pinned Vercel deployment.'
        : 'Source only. Preserved at its commit; not publicly deployed.';

  return <article className={'version-card' + (current ? ' version-card-current' : '')}>
    <div className="version-card-top">
      <span className="version-status">{statusLabel(version)}</span>
      <time dateTime={version.date}>{version.date}</time>
    </div>
    <h2>{current ? 'Latest' : version.id}</h2>
    <p className="version-summary">{version.summary}</p>
    <p className="version-detail">{detail}</p>
    <dl className="version-meta">
      <div><dt>Version</dt><dd><code>{version.id}</code></dd></div>
      <div><dt>Commit</dt><dd><a href={`${repo}/commit/${version.sourceCommit}`}><code>{shortCommit(version.sourceCommit)}</code></a></dd></div>
      {version.deployment?.branch && <div><dt>Branch</dt><dd><code>{version.deployment.branch}</code></dd></div>}
    </dl>
    {isVersionLive(version)
      ? <Link className="version-open" href={versionHref(version)}>{current ? 'Open latest' : 'Open this version'} <span aria-hidden="true">→</span></Link>
      : <a className="version-open version-open-source" href={`${repo}/commit/${version.sourceCommit}`}>View source <span aria-hidden="true">↗</span></a>}
  </article>;
}
