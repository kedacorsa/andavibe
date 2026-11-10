import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from './security-headers';

const API = 'https://api.andavibe.com';

function valueOf(headers: { key: string; value: string }[], key: string) {
  return headers.find((header) => header.key === key)?.value;
}

describe('security headers of the panel (control 18)', () => {
  it('sets CSP, nosniff, referrer policy, no framing, noindex and HSTS in production', () => {
    const headers = securityHeaders({ apiOrigin: API, production: true });

    expect(headers.map((header) => header.key)).toEqual([
      'Content-Security-Policy',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'X-Frame-Options',
      'X-Robots-Tag',
      'Strict-Transport-Security',
    ]);
    expect(valueOf(headers, 'X-Content-Type-Options')).toBe('nosniff');
    expect(valueOf(headers, 'X-Robots-Tag')).toBe('noindex, nofollow');
    expect(valueOf(headers, 'Strict-Transport-Security')).toContain('max-age=31536000');
  });

  it('leaves HSTS out in development, where there is no HTTPS', () => {
    const headers = securityHeaders({ apiOrigin: 'http://localhost:4000', production: false });

    expect(valueOf(headers, 'Strict-Transport-Security')).toBeUndefined();
  });

  it('lets the panel call only itself, the API, Cloudinary and Mapbox', () => {
    const csp = contentSecurityPolicy({ apiOrigin: API, production: true });

    expect(csp).toContain(
      `connect-src 'self' ${API} https://api.cloudinary.com https://api.mapbox.com https://events.mapbox.com;`,
    );
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("default-src 'self'");
  });

  it('allows eval only in development, for hot reload', () => {
    expect(contentSecurityPolicy({ apiOrigin: API, production: true })).not.toContain(
      'unsafe-eval',
    );
    expect(contentSecurityPolicy({ apiOrigin: API, production: false })).toContain('unsafe-eval');
  });
});
