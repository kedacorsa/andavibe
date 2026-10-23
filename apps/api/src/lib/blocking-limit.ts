import type { AppDeps } from '../app';
import { AppError } from './errors';
import { createLimiter, type Limit, type Limiter, retryAfterSeconds } from './rate-limit';

// Growing blocks last up to 2^MAX_DOUBLINGS times the window.
const MAX_DOUBLINGS = 5;
const PENALTY_MEMORY_SECONDS = 24 * 60 * 60;

/** Counts failures per key and, at the limit, blocks the key (D-034, D-037). */
export interface BlockingLimit {
  /** Seconds the key still has to wait; 0 when it may try. */
  wait: (key: string) => Promise<number>;
  /** Counts a failure; at the limit, blocks for a fixed time or a growing one. */
  fail: (key: string) => Promise<void>;
  /** Forgets the failures of the key, after a success. */
  clear: (key: string) => Promise<void>;
}

/**
 * A fixed block lasts `seconds`. A growing one lasts the window and doubles with each new
 * block in the last 24 hours.
 */
export function createBlockingLimit(
  deps: Pick<AppDeps, 'redis'>,
  name: string,
  limit: Limit,
  block: { grows: true } | { grows: false; seconds: number },
): BlockingLimit {
  const failures: Limiter = createLimiter(deps.redis, name, limit);
  const blocks = createLimiter(deps.redis, `${name}-penalty`, {
    points: 1_000,
    durationSeconds: PENALTY_MEMORY_SECONDS,
  });

  return {
    wait: async (key) => {
      const state = await failures.get(key);
      if (!state || state.consumedPoints < failures.points) return 0;
      return retryAfterSeconds(state) ?? 1;
    },
    fail: async (key) => {
      const { consumedPoints } = await failures.penalty(key, 1);
      if (consumedPoints < failures.points) return;
      let seconds = block.grows ? limit.durationSeconds : block.seconds;
      if (block.grows) {
        const count = (await blocks.penalty(key, 1)).consumedPoints;
        seconds *= 2 ** Math.min(count - 1, MAX_DOUBLINGS);
      }
      await failures.block(key, seconds);
    },
    clear: async (key) => {
      await failures.delete(key);
    },
  };
}

/** 429 with Retry-After when any wait is above zero. */
export function throwIfWaiting(...waits: number[]): void {
  const wait = Math.max(0, ...waits);
  if (wait > 0) {
    const error = new AppError('rate_limited');
    error.retryAfterSeconds = wait;
    throw error;
  }
}
