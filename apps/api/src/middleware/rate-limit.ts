import type { Request, RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { type Limiter, retryAfterSeconds } from '../lib/rate-limit';

/** Rejects with 429 and Retry-After once the key spends its points (control 17). */
export function rateLimit(
  limiter: Limiter,
  keyOf: (req: Request) => string = (req) => req.ip ?? 'unknown',
): RequestHandler {
  return async (req, res, next) => {
    try {
      await limiter.consume(keyOf(req));
    } catch (rejection) {
      const retryAfter = retryAfterSeconds(rejection);
      if (retryAfter === null) throw rejection;
      res.setHeader('Retry-After', String(retryAfter));
      throw new AppError('rate_limited');
    }
    next();
  };
}
