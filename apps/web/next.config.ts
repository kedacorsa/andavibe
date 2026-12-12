import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { securityHeaders } from './src/lib/security-headers';

if (!process.env.API_URL) throw new Error('Falta la variable de entorno API_URL');
const publicApiUrl = process.env.NEXT_PUBLIC_API_URL;
if (!publicApiUrl) throw new Error('Falta la variable de entorno NEXT_PUBLIC_API_URL');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // A cached page may be served while a new one is made for a day at most, not a year (D-089).
  expireTime: 86_400,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@andavibe/shared', '@andavibe/ui'],
  headers: () =>
    Promise.resolve([
      {
        source: '/:path*',
        headers: securityHeaders({
          apiOrigin: new URL(publicApiUrl).origin,
          production: process.env.NODE_ENV === 'production',
          analytics: Boolean(process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN),
        }),
      },
    ]),
};

export default withNextIntl(nextConfig);
