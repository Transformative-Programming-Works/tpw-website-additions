import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const registry = require('../../versions/registry.json');

export const LATEST_PATH = '/latest/';

export function getRegistry() {
  return registry;
}

export function getLatestVersion() {
  return registry.versions.find(version => version.id === registry.latest);
}

export function getVersion(id) {
  return registry.versions.find(version => version.id === id);
}

export function getPublicVersions() {
  return [...registry.versions]
    .filter(version => version.visibility === 'public')
    .sort((first, second) => {
      if (first.id === registry.latest) return -1;
      if (second.id === registry.latest) return 1;
      return second.date.localeCompare(first.date) || second.id.localeCompare(first.id);
    });
}

export function versionHref(version) {
  return version.id === registry.latest ? LATEST_PATH : '/versions/' + version.id + '/';
}

export function versionHrefForPath(version, path = '') {
  const base = versionHref(version);
  const rest = path.replace(/^\/+/, '');
  return rest ? base + rest : base;
}

export function isVersionLive(version) {
  return version.delivery === 'current' || version.delivery === 'archive' || Boolean(version.deployment?.url);
}

export function getSwitcherVersions() {
  return getPublicVersions()
    .filter(isVersionLive)
    .map(version => ({
      id: version.id,
      href: versionHref(version),
      current: version.id === registry.latest
    }));
}

export function shortCommit(commit) {
  return commit.slice(0, 7);
}
