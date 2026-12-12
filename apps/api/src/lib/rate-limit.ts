import { RateLimiterMemory, RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import type { Redis } from './redis';

export interface Limit {
  points: number;
  durationSeconds: number;
}

/** Starting limits from docs/03-api.md. Adjusted after the sprint 7 load test. */
export const DEFAULT_RATE_LIMITS = {
  publicRead: { points: 120, durationSeconds: 60 },
  // Public search, on top of the public read limit (D-067).
  search: { points: 30, durationSeconds: 60 },
  // Sign-in, in three tiers (D-034).
  loginByIpAndAccount: { points: 5, durationSeconds: 15 * 60 },
  loginByIp: { points: 20, durationSeconds: 15 * 60 },
  loginByAccount: { points: 50, durationSeconds: 60 * 60 },
  // Wrong two-factor codes per account, with a growing wait (D-037).
  mfaByAccount: { points: 5, durationSeconds: 15 * 60 },
  // The panel: per IP before the session lookup (D-042), then per signed-in user.
  adminByIp: { points: 1_200, durationSeconds: 60 },
  admin: { points: 300, durationSeconds: 60 },
  recovery: { points: 5, durationSeconds: 60 * 60 },
  recoveryEmailsByAccount: { points: 3, durationSeconds: 60 * 60 },
  // Sign-up on its own budget, and verification emails per account (D-078).
  register: { points: 5, durationSeconds: 60 * 60 },
  verifyEmailsByAccount: { points: 3, durationSeconds: 60 * 60 },
  // Saving and removing favorites and visits, per signed-in user (D-080).
  savedWrites: { points: 120, durationSeconds: 60 },
  // Anonymous interactions per IP (D-082).
  interactions: { points: 60, durationSeconds: 60 },
  // Accepting an invitation: tries per link, and wrong links per IP (D-059).
  inviteByToken: { points: 5, durationSeconds: 60 * 60 },
  inviteFailuresByIp: { points: 20, durationSeconds: 60 * 60 },
} satisfies Record<string, Limit>;

export type RateLimits = typeof DEFAULT_RATE_LIMITS;

export type Limiter = RateLimiterRedis;

/**
 * Counters live in Redis so every API instance shares them (docs/08-escalabilidad.md).
 * If Redis fails, an in-memory limiter per instance keeps the protection on.
 */
export function createLimiter(redis: Redis, name: string, limit: Limit): Limiter {
  return new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: `rl:${name}`,
    points: limit.points,
    duration: limit.durationSeconds,
    insuranceLimiter: new RateLimiterMemory({
      keyPrefix: `rl:${name}`,
      points: limit.points,
      duration: limit.durationSeconds,
    }),
  });
}

/** Seconds until the limiter lets the key through again, or null if it was not a limit. */
export function retryAfterSeconds(rejection: unknown): number | null {
  if (rejection instanceof RateLimiterRes) {
    return Math.max(1, Math.ceil(rejection.msBeforeNext / 1000));
  }
  return null;
}
