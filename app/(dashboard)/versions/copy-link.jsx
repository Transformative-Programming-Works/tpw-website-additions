'use client';

import { useState } from 'react';

export default function CopyLink({ href, name }) {
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState('');

  async function copy() {
    const url = new URL(href, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setManualLink('');
      setCopied(true);
    } catch {
      setManualLink(url);
    }
  }

  return <>
    <button type="button" className="version-copy" aria-label={`Copy link to ${name}`} onClick={copy} onBlur={() => setCopied(false)}>
      {copied ? 'Copied!' : 'Copy link'}
    </button>
    <span role="status" className={manualLink ? undefined : 'sr-only'}>
      {manualLink ? `Copy this link: ${manualLink}` : copied && 'Link copied'}
    </span>
  </>;
}
