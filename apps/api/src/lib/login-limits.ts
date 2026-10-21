import type { AppDeps } from '../app';
import { AppError } from './errors';
import { createLimiter, type Limiter, retryAfterSeconds } from './rate-limit';

// Each block lasts longer than the previous one for the same account or IP, up to
// 2^MAX_DOUBLINGS times the window (docs/03-api.md: "espera creciente").
const MAX_DOUBLINGS = 5;
const PENALTY_MEMORY_SECONDS = 24 * 60 * 60;

export interface LoginLimits {
  /** Throws 429 if this IP or account is blocked. Call before checking the password. */
  assertAllowed: (ip: string, email: string) => Promise<void>;
  /** Counts a failed attempt; when the limit is reached, blocks with a growing wait. */
  recordFailure: (ip: string, email: string) => Promise<void>;
  /** A correct password clears the account's failures. */
  recordSuccess: (email: string) => Promise<void>;
}

export function createLoginLimits(deps: Pick<AppDeps, 'redis' | 'rateLimits'>): LoginLimits {
  const byIp = createLimiter(deps.redis, 'login-ip', deps.rateLimits.loginByIp);
  const byAccount = createLimiter(deps.redis, 'login-account', deps.rateLimits.loginByAccount);
  const penalties = createLimiter(deps.redis, 'login-penalty', {
    points: 1_000,
    durationSeconds: PENALTY_MEMORY_SECONDS,
  });

  async function isBlocked(limiter: Limiter, key: string, points: number): Promise<number | null> {
    const state = await limiter.get(key);
    if (!state || state.consumedPoints < points) return null;
    return retryAfterSeconds(state) ?? 1;
  }

  async function failOn(limiter: Limiter, key: string, durationSeconds: number): Promise<void> {
    const result = await limiter.penalty(key, 1);
    if (result.consumedPoints < limiter.points) return;
    const blocks = (await penalties.penalty(key, 1)).consumedPoints;
    const doublings = Math.min(blocks - 1, MAX_DOUBLINGS);
    await limiter.block(key, durationSeconds * 2 ** doublings);
  }

  return {
    assertAllowed: async (ip, email) => {
      const waits = await Promise.all([
        isBlocked(byIp, ip, deps.rateLimits.loginByIp.points),
        isBlocked(byAccount, email, deps.rateLimits.loginByAccount.points),
      ]);
      const wait = Math.max(...waits.map((seconds) => seconds ?? 0));
      if (wait > 0) {
        const error = new AppError('rate_limited');
        error.retryAfterSeconds = wait;
        throw error;
      }
    },
    recordFailure: async (ip, email) => {
      await Promise.all([
        failOn(byIp, ip, deps.rateLimits.loginByIp.durationSeconds),
        failOn(byAccount, email, deps.rateLimits.loginByAccount.durationSeconds),
      ]);
    },
    recordSuccess: async (email) => {
      await byAccount.delete(email);
    },
  };
}
