'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authClient } from '../../../lib/server/auth-client.js';
import { EmbedAccountContext } from '../../../lib/embed-context.js';
import { embedHref } from '../../../lib/embedding.js';

export default function EmbedRuntime({ account = '', parentOrigins, children }) {
  const root = useRef(null);
  const router = useRouter();
  const [message, setMessage] = useState('');

  useEffect(() => {
    const element = root.current;
    let parentOrigin;
    let lastHeight = 0;
    let frame;
    const allowed = new Set([...parentOrigins, location.origin]);
    function sendSize() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = Math.ceil(element.getBoundingClientRect().height);
        if (!parentOrigin || window.parent === window || height === lastHeight) return;
        lastHeight = height;
        window.parent.postMessage({ type: 'tpw:embed:resize', height }, parentOrigin);
      });
    }
    function handshake(event) {
      if (event.source !== window.parent || !allowed.has(event.origin) || event.data?.type !== 'tpw:embed:init') return;
      parentOrigin = event.origin;
      lastHeight = 0;
      sendSize();
    }
    const observer = new ResizeObserver(sendSize);
    observer.observe(element);
    window.addEventListener('message', handshake);
    // No private data: the parent replies with an origin-checked handshake. This
    // also works after login, when document.referrer points to the app itself.
    if (window.parent !== window) window.parent.postMessage({ type: 'tpw:embed:ready' }, '*');
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('message', handshake);
    };
  }, [parentOrigins]);

  useEffect(() => {
    if (!account) return;
    let active = true;
    let checking = false;
    async function checkSession() {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      try {
        // This auth endpoint can refresh the persistent session cookie; RSC reads cannot.
        const session = await authClient.getSession();
        if (session.error) return; // Keep answers in place during a network outage.
        const response = await fetch('/api/pilot-account/?org=' + encodeURIComponent(account), { cache: 'no-store' });
        if (active && (!session.data || [401, 403].includes(response.status))) router.refresh();
      } catch { /* Reporting requests still enforce permissions during an outage. */ }
      finally { checking = false; }
    }
    checkSession();
    const timer = setInterval(checkSession, 60000);
    window.addEventListener('focus', checkSession);
    document.addEventListener('visibilitychange', checkSession);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', checkSession);
      document.removeEventListener('visibilitychange', checkSession);
    };
  }, [account, router]);

  async function signOut() {
    setMessage('');
    try {
      const { error } = await authClient.signOut();
      if (error) throw error;
      router.refresh();
    } catch { setMessage('Sign-out could not be confirmed. Please try again.'); }
  }

  function navigate(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    const href = embedHref(url.href, account);
    if (!href) return;
    event.preventDefault();
    event.stopPropagation();
    router.push(href);
  }

  return <EmbedAccountContext value={account}>
    <div ref={root} className="tpw-embed" onClickCapture={navigate}>
      {children}
      {account && <div className="tpw-embed-session noprint">
        <button type="button" onClick={signOut}>Sign out</button>
        <span role="status">{message}</span>
      </div>}
    </div>
  </EmbedAccountContext>;
}
