import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { closeDeps, createTestDeps, GENEROUS_LIMITS, resetRedis } from '../../tests/helpers';
import { AppError } from './errors';
import { createLoginLimits, SOFT_ACCOUNT_BLOCK_SECONDS } from './login-limits';

// Small limits so each tier can be reached in a few calls (D-034).
const deps = createTestDeps({
  rateLimits: {
    ...GENEROUS_LIMITS,
    loginByIpAndAccount: { points: 2, durationSeconds: 60 },
    loginByIp: { points: 4, durationSeconds: 60 },
    loginByAccount: { points: 3, durationSeconds: 60 * 60 },
  },
});
const limits = createLoginLimits(deps);
const OWNER = 'owner@andavibe.test';
const ATTACKER_IP = '203.0.113.10';
const OWNER_IP = '198.51.100.20';

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await resetRedis(deps);
  await closeDeps(deps);
});

async function waitSeconds(ip: string, email = OWNER): Promise<number | null> {
  try {
    await limits.assertAllowed(ip, email);
    return null;
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'rate_limited') throw error;
    return error.retryAfterSeconds ?? null;
  }
}

describe('IP and account tier', () => {
  it('blocks the pair at the limit and doubles the wait on each new block', async () => {
    await limits.recordFailure(ATTACKER_IP, OWNER);
    expect(await waitSeconds(ATTACKER_IP)).toBeNull();
    await limits.recordFailure(ATTACKER_IP, OWNER);
    const first = await waitSeconds(ATTACKER_IP);

    // The first block expires; the same pair fails again and waits twice as long. The account
    // counter is cleared too, so its own 15-minute tier does not hide the pair's wait.
    await deps.redis.del(`rl:login-pair:${ATTACKER_IP}|${OWNER}`, `rl:login-account:${OWNER}`);
    await limits.recordFailure(ATTACKER_IP, OWNER);
    await limits.recordFailure(ATTACKER_IP, OWNER);
    const second = await waitSeconds(ATTACKER_IP);

    expect(first).toBeGreaterThan(55);
    expect(first).toBeLessThanOrEqual(60);
    expect(second).toBeGreaterThan(115);
    expect(second).toBeLessThanOrEqual(120);
  });

  it('lets the owner in from another IP after an attacker used up the attempts', async () => {
    await limits.recordFailure(ATTACKER_IP, OWNER);
    await limits.recordFailure(ATTACKER_IP, OWNER);

    expect(await waitSeconds(ATTACKER_IP)).toBeGreaterThan(0);
    expect(await waitSeconds(OWNER_IP)).toBeNull();
  });

  it('clears the pair and the account after a correct password', async () => {
    await limits.recordFailure(OWNER_IP, OWNER);
    await limits.recordSuccess(OWNER_IP, OWNER);
    await limits.recordFailure(OWNER_IP, OWNER);

    expect(await waitSeconds(OWNER_IP)).toBeNull();
  });
});

describe('IP tier', () => {
  it('blocks an IP that fails against many accounts', async () => {
    for (let i = 0; i < 4; i += 1) {
      await limits.recordFailure(ATTACKER_IP, `account-${String(i)}@andavibe.test`);
    }

    expect(await waitSeconds(ATTACKER_IP, 'someone-else@andavibe.test')).toBeGreaterThan(55);
    expect(await waitSeconds(OWNER_IP, 'someone-else@andavibe.test')).toBeNull();
  });
});

describe('account tier', () => {
  it('slows guessing spread over many IPs with a block that never passes 15 minutes', async () => {
    const waits: (number | null)[] = [];
    for (let round = 0; round < 3; round += 1) {
      for (let i = 0; i < 3; i += 1) {
        await limits.recordFailure(`192.0.2.${String(round * 10 + i)}`, OWNER);
      }
      waits.push(await waitSeconds(`192.0.2.${String(100 + round)}`));
      // The block expires and the spread attack starts again.
      await deps.redis.del(`rl:login-account:${OWNER}`);
    }

    for (const wait of waits) {
      expect(wait).toBeGreaterThan(SOFT_ACCOUNT_BLOCK_SECONDS - 5);
      expect(wait).toBeLessThanOrEqual(SOFT_ACCOUNT_BLOCK_SECONDS);
    }
  });
});
