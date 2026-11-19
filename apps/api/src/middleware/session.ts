import type { RequestHandler } from 'express';
import type { AppDeps } from '../app';
import { clearCookie, readCookie, setCookie } from '../lib/cookies';
import { AppError } from '../lib/errors';
import { findSession } from '../lib/sessions';
import { accessOf } from '../modules/me/me.service';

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

/**
 * Guard for the panel (/v1/{city}/admin and /v1/admin): admin, editor and superadmin need a
 * session that passed two-factor, or get 401 mfa_required (D-037). Anyone else goes on, and
 * the permission check answers them.
 */
export function requireMfa(deps: Pick<AppDeps, 'db'>): RequestHandler {
  return async (_req, res, next) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    if (!current.mfaVerified && (await accessOf(deps, current.user)).mfa) {
      throw new AppError('mfa_required');
    }
    next();
  };
}
