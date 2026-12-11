import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from './security-headers';

const API = 'https://api.andavibe.com';

function directives(production: boolean, analytics = false): Record<string, string[]> {
  return Object.fromEntries(
    contentSecurityPolicy({ apiOrigin: API, production, analytics })
      .split('; ')
      .map((directive) => {
        const [name = '', ...values] = directive.split(' ');
        return [name, values];
      }),
  );
}

describe('content security policy (control 18)', () => {
  it('allows only the site, Cloudinary images, OpenFreeMap and the API', () => {
    const csp = directives(true);

    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['img-src']).toEqual(
      expect.arrayContaining(['https://res.cloudinary.com', 'https://tiles.openfreemap.org']),
    );
    expect(csp['connect-src']).toEqual(["'self'", API, 'https://tiles.openfreemap.org']);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['upgrade-insecure-requests']).toEqual([]);
  });

  it('lets only Turnstile load a script from outside and show a frame (D-081)', () => {
    const csp = directives(true);
    expect(csp['script-src']).toEqual([
      "'self'",
      "'unsafe-inline'",
      'https://challenges.cloudflare.com',
    ]);
    expect(csp['frame-src']).toEqual(['https://challenges.cloudflare.com']);
  });

  it('allows eval and the hot reload socket only in development', () => {
    expect(directives(true)['script-src']).not.toContain("'unsafe-eval'");
    expect(directives(false)['script-src']).toContain("'unsafe-eval'");
    expect(directives(false)['connect-src']).toContain('ws://localhost:3000');
  });
});

describe('securityHeaders', () => {
  const names = (production: boolean) =>
    securityHeaders({ apiOrigin: API, production, analytics: false }).map((header) => header.key);

  it('sends the headers of control 18, HSTS only in production', () => {
    expect(names(true)).toEqual(
      expect.arrayContaining([
        'Content-Security-Policy',
        'X-Content-Type-Options',
        'Referrer-Policy',
        'X-Frame-Options',
        'Strict-Transport-Security',
      ]),
    );
    expect(names(false)).not.toContain('Strict-Transport-Security');
  });

  it('lets only this site ask for the location', () => {
    const policy = securityHeaders({ apiOrigin: API, production: true, analytics: false }).find(
      (header) => header.key === 'Permissions-Policy',
    );
    expect(policy?.value).toContain('geolocation=(self)');
  });
});

describe('Cloudflare Web Analytics (D-084)', () => {
  it('allows its beacon and endpoint only when there is a token', () => {
    const off = directives(true);
    expect(off['script-src']).not.toContain('https://static.cloudflareinsights.com');
    expect(off['connect-src']).not.toContain('https://cloudflareinsights.com');

    const on = directives(true, true);
    expect(on['script-src']).toContain('https://static.cloudflareinsights.com');
    expect(on['connect-src']).toContain('https://cloudflareinsights.com');
  });
});
