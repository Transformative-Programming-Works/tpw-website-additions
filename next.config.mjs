import { embedParentOrigins } from './lib/server/embed-config.js';
import { getPublicVersions } from './lib/versions/registry.js';

const staticArchives = getPublicVersions()
  .filter(version => version.delivery === 'archive')
  .map(version => ({
    prefix: `/versions/${version.id}`,
    base: version.archiveBase,
    directories: version.codename === 'paper-heron'
      ? ['team-form', 'team-dashboard', 'form-demo', 'intake', 'members', 'dashboard']
      : []
  }));

export default {
  trailingSlash: true,
  // The member submission history now lives on the Submissions tab; keep old links working.
  async redirects() {
    return [
      { source: '/v/:path*/', destination: '/versions/:path*/', permanent: true },
      { source: '/v/:path*', destination: '/versions/:path*', permanent: true },
      { source: '/team-dashboard/submission-data', destination: '/team-dashboard/submissions/', permanent: false },
      // The static hackathon snapshot excludes the 84 MB mirrored thetpw.org site;
      // send those links to the live site instead of a dead end.
      { source: '/versions/2026.10.26-paper-heron/site', destination: 'https://www.thetpw.org/', permanent: false },
      { source: '/versions/2026.10.26-paper-heron/site/', destination: 'https://www.thetpw.org/', permanent: false },
      { source: '/versions/2026.10.26-paper-heron/site/:path*', destination: 'https://www.thetpw.org/:path*', permanent: false },
    ];
  },
  async rewrites() {
    return {
      beforeFiles: staticArchives.flatMap(archive => [
        { source: archive.prefix, destination: `${archive.base}/index.html` },
        { source: `${archive.prefix}/`, destination: `${archive.base}/index.html` },
        ...archive.directories.flatMap(directory => [
          { source: `${archive.prefix}/${directory}`, destination: `${archive.base}/${directory}/index.html` },
          { source: `${archive.prefix}/${directory}/`, destination: `${archive.base}/${directory}/index.html` },
        ]),
        { source: `${archive.prefix}/:path*`, destination: `${archive.base}/:path*` },
      ]),
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self';" },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        source: '/embed/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: ["frame-ancestors 'self'", ...embedParentOrigins()].join(' ') + ';' },
        ],
      },
    ];
  },
};
