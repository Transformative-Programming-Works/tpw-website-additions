export function relativePathFrom(pathname, prefix) {
  const rest = pathname.slice(prefix.length);
  return '/' + rest.replace(/^\/+/, '');
}

export function withVersionPath(baseUrl, rest) {
  const target = new URL(baseUrl);
  const basePath = target.pathname.replace(/\/+$/, '');
  const relative = rest.replace(/^\/+/, '');
  target.pathname = basePath + '/' + relative;
  return target;
}
