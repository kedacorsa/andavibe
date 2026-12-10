// Security headers of the panel (control 18 of docs/07-seguridad.md). Built here, as a pure
// function, so next.config.ts stays thin and the policy has a test.

import { MAP_TILES_ORIGIN } from '@andavibe/ui';

export interface HeaderOptions {
  /** Origin of the API the panel talks to, from NEXT_PUBLIC_API_URL. */
  apiOrigin: string;
  production: boolean;
}

/**
 * The panel only loads its own code. Outside of that it may call the API, upload to
 * Cloudinary and show its images, and load the OpenFreeMap tiles of the maps (D-065). Next.js needs inline
 * scripts to hydrate, and eval only for hot reload in development.
 */
export function contentSecurityPolicy({ apiOrigin, production }: HeaderOptions): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(production ? [] : ["'unsafe-eval'"])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', MAP_TILES_ORIGIN],
    'font-src': ["'self'"],
    'connect-src': [
      "'self'",
      apiOrigin,
      'https://api.cloudinary.com',
      MAP_TILES_ORIGIN,
      ...(production ? [] : ['ws://localhost:3001']),
    ],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** Headers for every response of the panel. HSTS only in production, where HTTPS is certain. */
export function securityHeaders(options: HeaderOptions): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'DENY' },
    // The panel is never indexed (docs/04-pantallas.md).
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ...(options.production
      ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
      : []),
  ];
}
