import { embedParentOrigins } from './lib/server/embed-config.js';

const staticArchives = [
  {
    prefix: '/v/2026.10.26-paper-heron',
    base: '/versions/paper-heron',
    directories: ['team-form', 'team-dashboard', 'form-demo', 'intake', 'members', 'dashboard']
  },
  {
    prefix: '/v/2026.12.14-woven-wren',
    base: '/versions/woven-wren',
    directories: []
  },
  {
    prefix: '/v/2026.12.14-calm-crane',
    base: '/versions/calm-crane',
    directories: []
  },
  {
    prefix: '/v/2026.12.15-nimble-newt',
    base: '/versions/nimble-newt',
    directories: []
  },
  {
    prefix: '/v/2026.12.17-steady-quail',
    base: '/versions/steady-quail',
    directories: []
  },
  {
    prefix: '/v/2026.12.24-timely-tern',
    base: '/versions/timely-tern',
    directories: []
  },
  {
    prefix: '/v/2026.12.28-edge-egret',
    base: '/versions/edge-egret',
    directories: []
  },
  {
    prefix: '/v/2026.12.30-clear-kestrel',
    base: '/versions/clear-kestrel',
    directories: []
  }
];

export default {
  trailingSlash: true,
  // The member submission history now lives on the Submissions tab; keep old links working.
  async redirects() {
    return [
      { source: '/team-dashboard/submission-data', destination: '/team-dashboard/submissions/', permanent: false },
      // The static hackathon snapshot excludes the 84 MB mirrored thetpw.org site;
      // send those links to the live site instead of a dead end.
      { source: '/v/2026.10.26-paper-heron/site', destination: 'https://www.thetpw.org/', permanent: false },
      { source: '/v/2026.10.26-paper-heron/site/', destination: 'https://www.thetpw.org/', permanent: false },
      { source: '/v/2026.10.26-paper-heron/site/:path*', destination: 'https://www.thetpw.org/:path*', permanent: false },
    ];
  },
  async rewrites() {
    // Static prototype versions have no build step. Keep their canonical /v/
    // URLs while serving immutable snapshots from public/.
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
