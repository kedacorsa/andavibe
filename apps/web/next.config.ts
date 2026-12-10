import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

if (!process.env.API_URL) throw new Error('Falta la variable de entorno API_URL');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@andavibe/shared', '@andavibe/ui'],
};

export default withNextIntl(nextConfig);
