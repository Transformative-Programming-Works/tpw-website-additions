import { embedParentOrigins } from './lib/server/embed-config.js';

export default {
  trailingSlash: true,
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
