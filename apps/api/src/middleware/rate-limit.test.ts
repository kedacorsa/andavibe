import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  closeDeps,
  createTestDeps,
  DEFAULT_RATE_LIMITS,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../tests/helpers';
import { type AppDeps, createApp } from '../app';

describe('public rate limit', () => {
  let deps: AppDeps;
  let server: RunningServer;

  beforeAll(async () => {
    deps = createTestDeps({ rateLimits: DEFAULT_RATE_LIMITS });
    await resetRedis(deps);
    server = await startServer(createApp(deps));
  });

  afterAll(async () => {
    await resetRedis(deps);
    await server.close();
    await closeDeps(deps);
  });

  it('answers 429 with Retry-After after 120 requests in a minute from one IP', async () => {
    const { points } = DEFAULT_RATE_LIMITS.publicRead;
    for (let i = 0; i < points; i += 1) {
      const res = await fetch(server.url('/v1/anything'));
      expect(res.status).toBe(404);
    }

    const limited = await fetch(server.url('/v1/anything'));

    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await limited.json()).toMatchObject({ error: { code: 'rate_limited' } });
  });

  it('applies the same limit to GET /', async () => {
    const res = await fetch(server.url('/'));

    expect(res.status).toBe(429);
  });

  it('never limits the health checks', async () => {
    expect((await fetch(server.url('/healthz'))).status).toBe(200);
    expect((await fetch(server.url('/readyz'))).status).toBe(200);
  });
});
