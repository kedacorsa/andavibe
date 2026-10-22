import type { RequestHandler } from 'express';
import type { AppDeps } from '../app';
import { isValidCsrf } from '../lib/csrf';
import { AppError } from '../lib/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Every write needs an allowed Origin and a valid X-CSRF-Token, sign-in included (D-030). */
export function csrf(deps: Pick<AppDeps, 'config'>): RequestHandler {
  return (req, _res, next) => {
    if (!SAFE_METHODS.has(req.method) && !isValidCsrf(req, deps.config)) {
      throw new AppError('csrf_failed');
    }
    next();
  };
}
