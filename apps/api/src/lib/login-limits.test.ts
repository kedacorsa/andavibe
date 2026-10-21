import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDeps, createTestDeps, GENEROUS_LIMITS, resetRedis } from '../../tests/helpers';
import { AppError } from './errors';
import { createLoginLimits } from './login-limits';

const deps = createTestDeps({
  rateLimits: {
    ...GENEROUS_LIMITS,
    loginByIp: { points: 100, durationSeconds: 60 },
    loginByAccount: { points: 2, durationSeconds: 60 },
  },
});
const limits = createLoginLimits(deps);
const EMAIL = 'limits@andavibe.test';

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await resetRedis(deps);
  await closeDeps(deps);
});

async function waitSeconds(ip: string): Promise<number | null> {
  try {
    await limits.assertAllowed(ip, EMAIL);
    return null;
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'rate_limited') throw error;
    return error.retryAfterSeconds ?? null;
  }
}

describe('login limits', () => {
  it('blocks after the limit and doubles the wait on every new block', async () => {
    await limits.recordFailure('198.51.100.1', EMAIL);
    expect(await waitSeconds('198.51.100.1')).toBeNull();
    await limits.recordFailure('198.51.100.1', EMAIL);
    const firstBlock = await waitSeconds('198.51.100.1');

    // The first block expires; the account fails again and gets twice the wait.
    await deps.redis.del(`rl:login-account:${EMAIL}`);
    await limits.recordFailure('198.51.100.1', EMAIL);
    await limits.recordFailure('198.51.100.1', EMAIL);
    const secondBlock = await waitSeconds('198.51.100.1');

    expect(firstBlock).toBeGreaterThan(55);
    expect(firstBlock).toBeLessThanOrEqual(60);
    expect(secondBlock).toBeGreaterThan(115);
    expect(secondBlock).toBeLessThanOrEqual(120);
  });

  it('blocks the account from any IP', async () => {
    await limits.recordFailure('198.51.100.1', EMAIL);
    await limits.recordFailure('198.51.100.2', EMAIL);

    expect(await waitSeconds('203.0.113.9')).toBeGreaterThan(0);
  });

  it('clears the account failures after a correct password', async () => {
    await limits.recordFailure('198.51.100.1', EMAIL);
    await limits.recordSuccess(EMAIL);
    await limits.recordFailure('198.51.100.1', EMAIL);

    expect(await waitSeconds('198.51.100.1')).toBeNull();
  });
});
