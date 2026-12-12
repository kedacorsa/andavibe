// Security headers of the public site (control 18 of docs/07-seguridad.md). A pure function,
// so next.config.ts stays thin and the policy has a test.

import { MAP_TILES_ORIGIN } from '@andavibe/ui';

export interface HeaderOptions {
  /** Origin of the API the browser calls for the search, from NEXT_PUBLIC_API_URL. */
  apiOrigin: string;
  production: boolean;
  /** A Cloudflare Web Analytics token is set: its beacon script and endpoint are allowed (D-084). */
  analytics: boolean;
}

const CLOUDINARY_ORIGIN = 'https://res.cloudinary.com';
/** Turnstile, the captcha of sign-up and recovery: its script and its frame (D-081). */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
/** Cloudflare Web Analytics: where the beacon script comes from and where it reports (D-084). */
export const ANALYTICS_SCRIPT_ORIGIN = 'https://static.cloudflareinsights.com';
export const ANALYTICS_REPORT_ORIGIN = 'https://cloudflareinsights.com';

/**
 * The site only runs its own code. It shows Cloudinary images and OpenFreeMap tiles, calls the
 * API for the search and loads the tiles of the map (D-065, D-067). The Turnstile captcha runs
 * its script and its frame from Cloudflare (D-081), and, with a token, the analytics beacon loads
 * from Cloudflare and reports there (D-084). Next.js needs inline
 * scripts to hydrate (and the JSON-LD blocks are inline), the city theme is an inline style,
 * and eval is only for hot reload in development.
 */
export function contentSecurityPolicy({ apiOrigin, production, analytics }: HeaderOptions): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      "'unsafe-inline'",
      TURNSTILE_ORIGIN,
      ...(analytics ? [ANALYTICS_SCRIPT_ORIGIN] : []),
      ...(production ? [] : ["'unsafe-eval'"]),
    ],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', CLOUDINARY_ORIGIN, MAP_TILES_ORIGIN],
    'font-src': ["'self'"],
    'connect-src': [
      "'self'",
      apiOrigin,
      MAP_TILES_ORIGIN,
      ...(analytics ? [ANALYTICS_REPORT_ORIGIN] : []),
      ...(production ? [] : ['ws://localhost:3000']),
    ],
    'frame-src': [TURNSTILE_ORIGIN],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    ...(production ? { 'upgrade-insecure-requests': [] } : {}),
  };
  return Object.entries(directives)
    .map(([name, values]) => [name, ...values].join(' '))
    .join('; ');
}

/** Headers for every response of the site. HSTS only in production, where HTTPS is certain. */
export function securityHeaders(options: HeaderOptions): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    // "Near me" asks for the location on this site only; nothing else is used.
    {
      key: 'Permissions-Policy',
      value: 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()',
    },
    ...(options.production
      ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
      : []),
  ];
}
