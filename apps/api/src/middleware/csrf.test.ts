import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  getCsrf,
  type RunningServer,
  startServer,
  WEB_ORIGIN,
  writeHeaders,
} from '../../tests/helpers';
import { type AppDeps, createApp } from '../app';
import { csrf } from './csrf';
import { errorHandler } from './errors';

// Criterion: a write without a CSRF token is rejected.
let deps: AppDeps;
let api: RunningServer;
let probe: RunningServer;
let pair: CsrfPair;

beforeAll(async () => {
  deps = createTestDeps();
  api = await startServer(createApp(deps));
  pair = await getCsrf(api);

  const app = express();
  app.use(csrf(deps));
  app.all('/probe', (_req, res) => {
    res.json({ data: { ok: true } });
  });
  app.use(errorHandler(deps.logger));
  probe = await startServer(app);
});

afterAll(async () => {
  await Promise.all([api.close(), probe.close()]);
  await closeDeps(deps);
});

function post(headers: Record<string, string>) {
  return fetch(probe.url('/probe'), { method: 'POST', headers, body: '{}' });
}

describe('GET /v1/auth/csrf', () => {
  it('sets an httpOnly, Secure, SameSite=Lax cookie and returns a token', async () => {
    const res = await fetch(api.url('/v1/auth/csrf'));
    const cookie = res.headers.get('set-cookie') ?? '';

    expect(res.status).toBe(200);
    expect(cookie).toMatch(/^av_session_csrf=[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(await res.json()).toEqual({ data: { csrfToken: expect.any(String) as string } });
  });

  it('reuses the existing cookie and returns the same token', async () => {
    const res = await fetch(api.url('/v1/auth/csrf'), { headers: { cookie: pair.cookie } });

    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await res.json()).toEqual({ data: { csrfToken: pair.token } });
  });
});

describe('csrf middleware', () => {
  it('lets a write through with an allowed Origin and a matching token', async () => {
    expect((await post(writeHeaders(pair))).status).toBe(200);
  });

  it('lets reads through without a token', async () => {
    expect((await fetch(probe.url('/probe'))).status).toBe(200);
  });

  it.each<[string, () => Record<string, string>]>([
    ['without a token', () => ({ 'x-csrf-token': '' })],
    ['without the CSRF cookie', () => ({ cookie: '' })],
    ['without an Origin', () => ({ origin: '' })],
    ['from an origin outside the list', () => ({ origin: 'https://evil.example' })],
    ['with a token for another cookie', () => ({ cookie: `av_session_csrf=${'A'.repeat(43)}` })],
    ['with a tampered token', () => ({ 'x-csrf-token': `${pair.token.slice(0, -2)}xx` })],
  ])('rejects a write %s with 403 csrf_failed', async (_case, override) => {
    const headers = Object.fromEntries(
      Object.entries({ ...writeHeaders(pair), ...override() }).filter(([, value]) => value !== ''),
    );
    const res = await post(headers);

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'csrf_failed' } });
  });
});

describe('csrf in the app', () => {
  it('rejects a city write without a token before routing or validation', async () => {
    const res = await fetch(api.url('/v1/cali/places'), {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      body: '{"slug": 42}',
    });

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'csrf_failed' } });
  });
});
