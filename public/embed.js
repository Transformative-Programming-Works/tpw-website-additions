// Optional Squarespace helper. Only window geometry crosses the iframe boundary.
(() => {
  if (window.__tpwEmbedLoader) return;
  window.__tpwEmbedLoader = true;
  function frames() { return [...document.querySelectorAll('iframe[data-tpw-embed]')]; }
  function initialize(frame) {
    try {
      const url = new URL(frame.src);
      if (!url.pathname.startsWith('/embed/')) return;
      frame.contentWindow?.postMessage({ type: 'tpw:embed:init' }, url.origin);
    } catch { /* Ignore incomplete iframe markup. */ }
  }
  window.addEventListener('message', event => {
    if (!['tpw:embed:ready', 'tpw:embed:resize'].includes(event.data?.type)) return;
    const frame = frames().find(frame => {
      try { return frame.contentWindow === event.source && new URL(frame.src).origin === event.origin; }
      catch { return false; }
    });
    if (!frame) return;
    if (event.data.type === 'tpw:embed:ready') return initialize(frame);
    if (!Number.isFinite(event.data.height) || event.data.height < 100 || event.data.height > 30000) return;
    frame.style.height = Math.ceil(event.data.height) + 'px';
  });
  // load does not bubble; capture supports multiple frames and Squarespace-added blocks.
  document.addEventListener('load', event => {
    if (event.target.matches?.('iframe[data-tpw-embed]')) initialize(event.target);
  }, true);
  if (document.readyState === 'complete') frames().forEach(initialize);
  else window.addEventListener('load', () => frames().forEach(initialize), { once: true });
})();
