import type { Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors';
import { type Limiter, retryAfterSeconds } from '../lib/rate-limit';

/** Rejects with 429 and Retry-After once the key spends its points (control 17). */
export function rateLimit(
  limiter: Limiter,
  keyOf: (req: Request, res: Response) => string = (req) => req.ip ?? 'unknown',
): RequestHandler {
  return async (req, res, next) => {
    try {
      await limiter.consume(keyOf(req, res));
    } catch (rejection) {
      const retryAfter = retryAfterSeconds(rejection);
      if (retryAfter === null) throw rejection;
      res.setHeader('Retry-After', String(retryAfter));
      throw new AppError('rate_limited');
    }
    next();
  };
}

/**
 * The panel limit: per signed-in user, not per IP, so a team behind one office IP does not
 * share it. Goes after requireSession, since it needs the user.
 */
export function rateLimitPerUser(limiter: Limiter): RequestHandler {
  return rateLimit(limiter, (_req, res) => {
    const session = res.locals.session;
    if (!session) throw new AppError('unauthenticated');
    return session.user.id;
  });
}
