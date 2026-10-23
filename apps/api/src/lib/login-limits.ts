import type { AppDeps } from '../app';
import { createBlockingLimit, throwIfWaiting } from './blocking-limit';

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
    pair: createBlockingLimit(deps, 'login-pair', limits.loginByIpAndAccount, { grows: true }),
    ip: createBlockingLimit(deps, 'login-ip', limits.loginByIp, { grows: true }),
    account: createBlockingLimit(deps, 'login-account', limits.loginByAccount, {
      grows: false,
      seconds: SOFT_ACCOUNT_BLOCK_SECONDS,
    }),
  };
  const pairKey = (ip: string, email: string) => `${ip}|${email}`;

  return {
    assertAllowed: async (ip, email) => {
      throwIfWaiting(
        ...(await Promise.all([
          tiers.pair.wait(pairKey(ip, email)),
          tiers.ip.wait(ip),
          tiers.account.wait(email),
        ])),
      );
    },
    recordFailure: async (ip, email) => {
      await Promise.all([
        tiers.pair.fail(pairKey(ip, email)),
        tiers.ip.fail(ip),
        tiers.account.fail(email),
      ]);
    },
    recordSuccess: async (ip, email) => {
      await Promise.all([tiers.pair.clear(pairKey(ip, email)), tiers.account.clear(email)]);
    },
  };
}
