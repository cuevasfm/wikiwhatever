import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Keep native modules and packages with optional deps outside the webpack bundle
  serverExternalPackages: ['better-sqlite3', 'unzipper', 'pdf-parse', 'mammoth'],
  async headers() {
    return [
      {
        // Ensure the service worker is served as JS and never cached so PWA
        // updates reach clients immediately.
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
};

export default nextConfig;
