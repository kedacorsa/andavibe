import type { RequestHandler } from 'express';

/**
 * Security headers for a JSON API (control 18). Nothing here is meant to be rendered or
 * framed, so the CSP denies everything. HSTS only in production, where HTTPS is guaranteed.
 */
export function securityHeaders(options: { hsts: boolean }): RequestHandler {
  return (_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    // Public reads override this with their own cache rules.
    res.setHeader('Cache-Control', 'no-store');
    if (options.hsts) {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
    }
    next();
  };
}
