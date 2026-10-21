import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors';

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE';
const ALLOWED_HEADERS = 'Content-Type, X-CSRF-Token';
const EXPOSED_HEADERS = 'X-Request-Id, X-Cache';
const PREFLIGHT_MAX_AGE_SECONDS = '600';

/**
 * CORS with a closed list of origins and credentials, never `*` (docs/01-arquitectura.md).
 * An origin outside the list gets no CORS headers, so the browser blocks the response.
 */
export function cors(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.headers.origin;
    res.vary('Origin');
    const isAllowed = origin !== undefined && allowed.has(origin);

    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);
    }

    if (req.method === 'OPTIONS') {
      if (!isAllowed) throw new AppError('forbidden');
      res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      res.setHeader('Access-Control-Max-Age', PREFLIGHT_MAX_AGE_SECONDS);
      res.status(204).end();
      return;
    }
    next();
  };
}
