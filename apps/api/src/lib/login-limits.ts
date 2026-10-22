import type { AppDeps } from '../app';
import { AppError } from './errors';
import { createLimiter, type Limiter, retryAfterSeconds } from './rate-limit';

// Hard tiers block longer each time, up to 2^MAX_DOUBLINGS times the window.
const MAX_DOUBLINGS = 5;
const PENALTY_MEMORY_SECONDS = 24 * 60 * 60;
/** The account-wide tier never locks anyone out for longer than this (D-034). */
export const SOFT_ACCOUNT_BLOCK_SECONDS = 15 * 60;

export interface LoginLimits {
  /** Throws 429 if any tier blocks this attempt. Call before checking the password. */
  assertAllowed: (ip: string, email: string) => Promise<void>;
  /** Counts a failed attempt in every tier and blocks the ones that reach their limit. */
  recordFailure: (ip: string, email: string) => Promise<void>;
  /** A correct password clears the failures of the pair and of the account. */
  recordSuccess: (ip: string, email: string) => Promise<void>;
}

/**
 * Sign-in limits in three tiers (D-034):
 * - IP and account together: hard, with a growing wait. Stops guessing one account.
 * - IP alone: hard, with a growing wait. Stops trying many accounts from one place.
 * - Account alone: soft, a fixed 15 minutes. Slows guessing spread over many IPs without
 *   letting anyone keep the owner out, since the owner signs in from their own IP.
 */
export function createLoginLimits(deps: Pick<AppDeps, 'redis' | 'rateLimits'>): LoginLimits {
  const limits = deps.rateLimits;
  const tiers = {
    pair: createLimiter(deps.redis, 'login-pair', limits.loginByIpAndAccount),
    ip: createLimiter(deps.redis, 'login-ip', limits.loginByIp),
    account: createLimiter(deps.redis, 'login-account', limits.loginByAccount),
  };
  const penalties = createLimiter(deps.redis, 'login-penalty', {
    points: 1_000,
    durationSeconds: PENALTY_MEMORY_SECONDS,
  });
  const pairKey = (ip: string, email: string) => `${ip}|${email}`;

  async function waitFor(limiter: Limiter, key: string): Promise<number> {
    const state = await limiter.get(key);
    if (!state || state.consumedPoints < limiter.points) return 0;
    return retryAfterSeconds(state) ?? 1;
  }

  /** Counts a failure; at the limit, blocks for a fixed time or a growing one. */
  async function fail(
    limiter: Limiter,
    key: string,
    block: { seconds: number; grows: boolean },
  ): Promise<void> {
    const { consumedPoints } = await limiter.penalty(key, 1);
    if (consumedPoints < limiter.points) return;
    let seconds = block.seconds;
    if (block.grows) {
      const blocks = (await penalties.penalty(`${limiter.keyPrefix}:${key}`, 1)).consumedPoints;
      seconds *= 2 ** Math.min(blocks - 1, MAX_DOUBLINGS);
    }
    await limiter.block(key, seconds);
  }

  return {
    assertAllowed: async (ip, email) => {
      const waits = await Promise.all([
        waitFor(tiers.pair, pairKey(ip, email)),
        waitFor(tiers.ip, ip),
        waitFor(tiers.account, email),
      ]);
      const wait = Math.max(...waits);
      if (wait > 0) {
        const error = new AppError('rate_limited');
        error.retryAfterSeconds = wait;
        throw error;
      }
    },
    recordFailure: async (ip, email) => {
      await Promise.all([
        fail(tiers.pair, pairKey(ip, email), {
          seconds: limits.loginByIpAndAccount.durationSeconds,
          grows: true,
        }),
        fail(tiers.ip, ip, { seconds: limits.loginByIp.durationSeconds, grows: true }),
        fail(tiers.account, email, { seconds: SOFT_ACCOUNT_BLOCK_SECONDS, grows: false }),
      ]);
    },
    recordSuccess: async (ip, email) => {
      await Promise.all([tiers.pair.delete(pairKey(ip, email)), tiers.account.delete(email)]);
    },
  };
}
