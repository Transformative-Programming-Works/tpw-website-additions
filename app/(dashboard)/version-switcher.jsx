'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function VersionSwitcher({ versions = [] }) {
  const pathname = usePathname();
  if (!versions.length || pathname.startsWith('/embed/') || pathname === '/versions/') return null;

  return <details className="tpw-version-switcher noprint">
    <summary aria-label="Switch prototype version">Versions</summary>
    <div className="tpw-version-menu">
      <p>Prototype versions</p>
      {versions.map(version => <Link key={version.id} href={version.href} aria-current={version.current ? 'page' : undefined}>
        <span>{version.current ? 'Latest' : version.id}</span>
        {version.current && <small>{version.id}</small>}
      </Link>)}
      <Link className="tpw-version-all" href="/versions/">All versions <span aria-hidden="true">→</span></Link>
    </div>
    <style>{`
      .tpw-version-switcher {
        position: fixed;
        left: 18px;
        bottom: 18px;
        z-index: 30;
        color: #214c30;
        font: 600 13px/1.3 var(--tpw-text, ui-sans-serif, system-ui, sans-serif);
      }
      .tpw-version-switcher summary {
        display: flex;
        align-items: center;
        gap: 7px;
        width: max-content;
        padding: 8px 12px;
        border: 1px solid #b8d2be;
        border-radius: 999px;
        background: #edf6ef;
        box-shadow: 0 4px 16px #214c3018;
        cursor: pointer;
        list-style: none;
      }
      .tpw-version-switcher summary::-webkit-details-marker { display: none; }
      .tpw-version-switcher summary::after {
        content: '';
        width: 7px;
        height: 7px;
        border-right: 2px solid currentColor;
        border-bottom: 2px solid currentColor;
        transform: rotate(45deg) translateY(-2px);
      }
      .tpw-version-switcher[open] summary::after { transform: rotate(225deg) translate(-1px, -1px); }
      .tpw-version-switcher summary:focus-visible { outline: 3px solid #7cc089; outline-offset: 3px; }
      .tpw-version-menu {
        position: absolute;
        left: 0;
        bottom: calc(100% + 8px);
        display: grid;
        min-width: 260px;
        max-width: min(360px, calc(100vw - 36px));
        max-height: min(70vh, 480px);
        overflow-y: auto;
        padding: 10px;
        border: 1px solid #d4e2d6;
        border-radius: 12px;
        background: #fff;
        box-shadow: 0 10px 32px #214c3024;
      }
      .tpw-version-menu p {
        margin: 2px 8px 8px;
        color: #72776c;
        font-size: 11px;
        letter-spacing: .07em;
        text-transform: uppercase;
      }
      .tpw-version-menu a {
        display: grid;
        gap: 1px;
        padding: 8px;
        border-radius: 7px;
        color: #214c30;
        text-decoration: none;
      }
      .tpw-version-menu a:hover,
      .tpw-version-menu a[aria-current="page"] { background: #edf6ef; }
      .tpw-version-menu small { color: #72776c; font-weight: 400; }
      .tpw-version-all { margin-top: 4px; border-top: 1px solid #e4e7e0; color: #157a45 !important; }
      @media print { .tpw-version-switcher { display: none; } }
    `}</style>
  </details>;
}
