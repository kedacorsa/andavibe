import { describe, expect, it } from 'vitest';
import { createLimiter, retryAfterSeconds } from './rate-limit';
import { createRedis } from './redis';

describe('createLimiter', () => {
  it('keeps limiting in memory when Redis is unreachable', async () => {
    const deadRedis = createRedis('redis://127.0.0.1:6390/1');
    deadRedis.on('error', () => undefined);
    const limiter = createLimiter(deadRedis, 'insurance-test', { points: 2, durationSeconds: 60 });
    try {
      await limiter.consume('203.0.113.7');
      await limiter.consume('203.0.113.7');
      const rejection: unknown = await limiter
        .consume('203.0.113.7')
        .catch((error: unknown) => error);

      expect(retryAfterSeconds(rejection)).toBeGreaterThan(0);
    } finally {
      deadRedis.disconnect();
    }
  });
});
