import { getLatestVersion, getPublicVersions, getRegistry, isVersionLive, shortCommit, versionHref } from '../../../lib/versions/registry.js';
import CopyLink from './copy-link.jsx';

export const metadata = {
  title: 'Prototype gallery — TPW',
  robots: { index: false, follow: false }
};

export default function VersionsPage() {
  const current = getLatestVersion();
  const versions = getPublicVersions().filter(version => version.id !== current.id);
  const sourceOnly = versions.filter(version => !isVersionLive(version));

  return <main className="dashboard-layout choosing-account prototype-gallery">
    <link rel="stylesheet" href="/assets/versions.css" />
    <div className="workspace-content">
      <header className="dashboard-heading">
        <h1>Prototype gallery</h1>
        <p>Try different ways to report quarterly program activity. Use made-up numbers only.</p>
        <p>Copy a link to share the exact version you tried.</p>
      </header>
      <div className="versions-shell">
        <div className="versions-grid">
          {versions.filter(isVersionLive).map(version => <VersionCard key={version.id} version={version} />)}
        </div>
        <div className="versions-current">
          <span>Looking for the current reporting app?</span>
          <a className="version-open" href={versionHref(current)}>Open current app →</a>
          <SourceLink version={current} />
        </div>
        {sourceOnly.length > 0 && <details>
          <summary>Earlier versions available as code only</summary>
          {sourceOnly.map(version => <p key={version.id}>{version.id} · {version.summary} <SourceLink version={version} /></p>)}
        </details>}
      </div>
    </div>
  </main>;
}

function SourceLink({ version }) {
  return <a className="version-source" href={`${getRegistry().repo}/commit/${version.sourceCommit}`}>
    Code · {shortCommit(version.sourceCommit)}
  </a>;
}

function VersionCard({ version }) {
  const href = versionHref(version);
  const name = version.codename.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
  return <article className="version-card">
    <div className="version-card-top">
      <time dateTime={version.date}>{version.date}</time>
      <SourceLink version={version} />
    </div>
    <h2>{name}</h2>
    <p>{version.summary}</p>
    <div className="version-actions">
      <a className="version-open" href={href} aria-label={`Open ${name}`}>Open prototype →</a>
      <CopyLink href={href} name={name} />
    </div>
  </article>;
}
