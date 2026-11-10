import type { NextConfig } from 'next';
import { securityHeaders } from './src/lib/security-headers';

const apiUrl = process.env.NEXT_PUBLIC_API_URL;
if (!apiUrl) throw new Error('Missing environment variable NEXT_PUBLIC_API_URL');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@andavibe/shared', '@andavibe/ui'],
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: securityHeaders({
          apiOrigin: new URL(apiUrl).origin,
          production: process.env.NODE_ENV === 'production',
        }),
      },
    ]),
};

export default nextConfig;
