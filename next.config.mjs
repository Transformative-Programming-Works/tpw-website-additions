import { embedParentOrigins } from './lib/server/embed-config.js';

const paperHeron = {
  prefix: '/v/2026.10.26-paper-heron',
  base: '/versions/paper-heron',
  directories: ['team-form', 'team-dashboard', 'form-demo', 'intake', 'members', 'dashboard']
};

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
    // The first hackathon version is static HTML with no build step. Keep its
    // canonical /v/ URL while serving the immutable snapshot from public/.
    return {
      beforeFiles: [
        { source: paperHeron.prefix, destination: `${paperHeron.base}/index.html` },
        { source: `${paperHeron.prefix}/`, destination: `${paperHeron.base}/index.html` },
        ...paperHeron.directories.flatMap(directory => [
          { source: `${paperHeron.prefix}/${directory}`, destination: `${paperHeron.base}/${directory}/index.html` },
          { source: `${paperHeron.prefix}/${directory}/`, destination: `${paperHeron.base}/${directory}/index.html` },
        ]),
        { source: `${paperHeron.prefix}/:path*`, destination: `${paperHeron.base}/:path*` },
      ],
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
