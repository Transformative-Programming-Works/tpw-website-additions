export function embedParentOrigins(value = process.env.TPW_EMBED_PARENT_ORIGINS) {
  const values = value === undefined ? [
    'https://www.thetpw.org',
    'https://thetpw.org',
    'https://chicory-triceratops-2blp.squarespace.com',
  ] : value.split(',').map(item => item.trim()).filter(Boolean);
  return [...new Set(values.map(value => {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash || url.hostname.includes('*')) {
      throw new Error('TPW_EMBED_PARENT_ORIGINS must contain exact HTTPS origins (HTTP loopback is allowed for tests).');
    }
    return url.origin;
  }))];
}
