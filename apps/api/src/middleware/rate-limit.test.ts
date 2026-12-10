import type { DbClient } from '@andavibe/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createMigrator, createUser, removeUser } from '../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  DEFAULT_RATE_LIMITS,
  GENEROUS_LIMITS,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  writeHeaders,
} from '../../tests/helpers';
import { signWebRequest, WEB_SIGNATURE_HEADER } from '@andavibe/shared/web-signature';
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

describe('signed reads of the web server (D-074)', () => {
  const SECRET = 'web-signing-secret-for-the-tests-only';
  const POINTS = 3;
  let deps: AppDeps;
  let server: RunningServer;

  const signed = (path: string, method = 'GET') => ({
    method,
    headers: { [WEB_SIGNATURE_HEADER]: signWebRequest(SECRET, method, path) },
  });

  beforeAll(async () => {
    const base = createTestDeps({
      rateLimits: { ...GENEROUS_LIMITS, publicRead: { points: POINTS, durationSeconds: 60 } },
    });
    deps = { ...base, config: { ...base.config, webSigningSecret: SECRET } };
    await resetRedis(deps);
    server = await startServer(createApp(deps));
  });

  afterAll(async () => {
    await resetRedis(deps);
    await server.close();
    await closeDeps(deps);
  });

  it('never limits the web server, while the same IP without a signature gets 429', async () => {
    const path = '/v1/anything?locale=es';
    for (let i = 0; i < POINTS * 4; i += 1) {
      expect((await fetch(server.url(path), signed(path))).status).toBe(404);
    }

    for (let i = 0; i < POINTS; i += 1) {
      expect((await fetch(server.url(path))).status).toBe(404);
    }
    expect((await fetch(server.url(path))).status).toBe(429);
    expect((await fetch(server.url(path), signed(path))).status).toBe(404);
  });

  it('limits a signature copied to another path, a wrong one and a write', async () => {
    await resetRedis(deps);
    const copied = signed('/v1/cali/places');
    const wrong = { headers: { [WEB_SIGNATURE_HEADER]: 'made-up' } };
    const write = signed('/v1/anything', 'POST');

    for (let i = 0; i < POINTS; i += 1) {
      expect((await fetch(server.url('/v1/anything'), copied)).status).toBe(404);
    }
    expect((await fetch(server.url('/v1/anything'), copied)).status).toBe(429);
    expect((await fetch(server.url('/v1/anything'), wrong)).status).toBe(429);
    expect((await fetch(server.url('/v1/anything'), write)).status).toBe(429);
  });
});

describe('panel rate limit', () => {
  const EMAILS = ['limit-a@andavibe.test', 'limit-b@andavibe.test'];
  const PASSWORD = 'a-good-test-password';
  let deps: AppDeps;
  let migrator: DbClient;
  let server: RunningServer;
  let csrf: CsrfPair;

  beforeAll(async () => {
    // A small panel budget, and the rest generous, so only the panel limit can trip.
    deps = createTestDeps({
      rateLimits: { ...GENEROUS_LIMITS, admin: { points: 3, durationSeconds: 60 } },
    });
    migrator = createMigrator();
    for (const email of EMAILS) await createUser(migrator, { email, password: PASSWORD });
    await resetRedis(deps);
    server = await startServer(createApp(deps));
    csrf = await getCsrf(server);
  });

  afterAll(async () => {
    await resetRedis(deps);
    await server.close();
    for (const email of EMAILS) await removeUser(migrator, email);
    await migrator.close();
    await closeDeps(deps);
  });

  async function signIn(email: string): Promise<string> {
    const res = await fetch(server.url('/v1/auth/login'), {
      method: 'POST',
      headers: writeHeaders(csrf),
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  }

  it('counts per user, across the city and platform panels, from the same IP', async () => {
    const [first, second] = await Promise.all(EMAILS.map(signIn));
    const panel = (path: string, cookie = '') => fetch(server.url(path), { headers: { cookie } });

    expect((await panel('/v1/cali/admin/probe', first)).status).toBe(404);
    expect((await panel('/v1/admin/probe', first)).status).toBe(404);
    expect((await panel('/v1/cali/admin/probe', first)).status).toBe(404);
    const limited = await panel('/v1/cali/admin/probe', first);

    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await panel('/v1/cali/admin/probe', second)).status).toBe(404);
    // Without a session the answer is 401, and it spends nobody's budget.
    expect((await panel('/v1/cali/admin/probe')).status).toBe(401);
  });
});

describe('panel IP limit (D-042)', () => {
  let deps: AppDeps;
  let server: RunningServer;
  const PANEL_IP_POINTS = 5;

  beforeAll(async () => {
    deps = createTestDeps({
      rateLimits: {
        ...GENEROUS_LIMITS,
        publicRead: { points: 3, durationSeconds: 60 },
        adminByIp: { points: PANEL_IP_POINTS, durationSeconds: 60 },
      },
    });
    await resetRedis(deps);
    server = await startServer(createApp(deps));
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await resetRedis(deps);
    await server.close();
    await closeDeps(deps);
  });

  it('stops made-up cookies from one IP with 429 before they reach the database', async () => {
    const lookups = vi.spyOn(deps.db.db, 'select');
    const fake = (i: number) => ({ headers: { cookie: `av_session=made-up-${String(i)}` } });
    const paths = ['/v1/admin/probe', '/v1/cali/admin/probe'];

    for (let i = 0; i < PANEL_IP_POINTS; i += 1) {
      const res = await fetch(server.url(paths[i % 2] ?? ''), fake(i));
      expect(res.status).toBe(401);
    }
    const lookupsWhenBlocked = lookups.mock.calls.length;
    expect(lookupsWhenBlocked).toBeGreaterThan(0);

    for (let i = 0; i < 20; i += 1) {
      const res = await fetch(server.url(paths[i % 2] ?? ''), fake(100 + i));
      expect(res.status).toBe(429);
      expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    }
    expect(lookups.mock.calls.length).toBe(lookupsWhenBlocked);
  });

  it('keeps the panel and the public limit apart', async () => {
    // The panel requests above spent none of the public budget of 3.
    for (let i = 0; i < 3; i += 1) {
      expect((await fetch(server.url('/v1/anything'))).status).toBe(404);
    }
    expect((await fetch(server.url('/v1/anything'))).status).toBe(429);
  });
});
