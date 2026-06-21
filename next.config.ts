import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Keep native modules and packages with optional deps outside the webpack bundle
  serverExternalPackages: ['better-sqlite3', 'unzipper', 'pdf-parse', 'mammoth'],
};

export default nextConfig;
