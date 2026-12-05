import { embedParentOrigins } from './lib/server/embed-config.js';

export default {
  trailingSlash: true,
  // The member submission history now lives on the Submissions tab; keep old links working.
  async redirects() {
    return [
      { source: '/team-dashboard/submission-data', destination: '/team-dashboard/submissions/', permanent: false },
    ];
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
