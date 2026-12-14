import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: 'standalone',
  // Native module; must not be bundled.
  serverExternalPackages: ['better-sqlite3'],
  // next/image is not used; this also turns the unauthenticated /_next/image optimizer route off.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        // Baseline for every response. SAMEORIGIN rather than DENY: nothing frames these pages today
        // (previews are srcdoc iframes, which this does not touch), but a dashboard page may one day.
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
      {
        // The dashboard preview renders screens in a sandboxed (opaque-origin) iframe; fonts need CORS there.
        source: '/kiosk/fonts/:file*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ];
  },
};

export default nextConfig;
