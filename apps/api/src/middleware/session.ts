import type { RequestHandler } from 'express';
import type { AppDeps } from '../app';
import { clearCookie, readCookie, setCookie } from '../lib/cookies';
import { AppError } from '../lib/errors';
import { findSession } from '../lib/sessions';

/**
 * Reads the session cookie and, when it is valid, stores the user in res.locals.session.
 * No cookie or an invalid one leaves the request anonymous; it never fails here.
 */
export function session(deps: Pick<AppDeps, 'db' | 'config'>): RequestHandler {
  return async (req, res, next) => {
    const token = readCookie(req, deps.config.cookies.session);
    if (!token) {
      next();
      return;
    }
    const found = await findSession(deps.db.db, token);
    if (!found) {
      clearCookie(res, deps.config, deps.config.cookies.session);
      next();
      return;
    }
    res.locals.session = found.session;
    if (found.renewedMaxAgeSeconds !== null) {
      setCookie(res, deps.config, deps.config.cookies.session, token, found.renewedMaxAgeSeconds);
    }
    next();
  };
}

/** Guard for routes that need a signed-in user: 401 otherwise (control 6). */
export const requireSession: RequestHandler = (_req, res, next) => {
  if (!res.locals.session) throw new AppError('unauthenticated');
  next();
};
