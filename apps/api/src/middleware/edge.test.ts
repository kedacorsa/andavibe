import { Writable } from 'node:stream';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ADMIN_ORIGIN,
  closeDeps,
  createTestDeps,
  type RunningServer,
  startServer,
  WEB_ORIGIN,
} from '../../tests/helpers';
import { type AppDeps, createApp } from '../app';

// Headers, CORS and request log: the first two steps of the middleware chain.
const lines: Record<string, unknown>[] = [];
const sink = new Writable({
  write(chunk: Buffer, _encoding, done) {
    lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
    done();
  },
});

let deps: AppDeps;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps({ logger: pino(sink) });
  server = await startServer(createApp(deps));
});

afterAll(async () => {
  await server.close();
  await closeDeps(deps);
});

describe('security headers', () => {
  it('sends the API security headers on every response', async () => {
    for (const path of ['/', '/healthz', '/v1/missing']) {
      const res = await fetch(server.url(path));

      expect(res.headers.get('content-security-policy')).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(res.headers.get('x-frame-options')).toBe('DENY');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('x-powered-by')).toBeNull();
    }
  });

  it('leaves HSTS to production', async () => {
    const res = await fetch(server.url('/healthz'));

    expect(res.headers.get('strict-transport-security')).toBeNull();
  });
});

describe('CORS', () => {
  it('answers a preflight from an allowed origin with credentials', async () => {
    const res = await fetch(server.url('/v1/auth/login'), {
      method: 'OPTIONS',
      headers: {
        origin: ADMIN_ORIGIN,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type, x-csrf-token',
      },
    });

    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ADMIN_ORIGIN);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('access-control-allow-headers')).toBe('Content-Type, X-CSRF-Token');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('vary')).toContain('Origin');
  });

  it('rejects a preflight from an origin outside the list, without CORS headers', async () => {
    const res = await fetch(server.url('/v1/auth/login'), {
      method: 'OPTIONS',
      headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' },
    });

    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('allows credentials for a simple request from an allowed origin', async () => {
    const res = await fetch(server.url('/healthz'), { headers: { origin: WEB_ORIGIN } });

    expect(res.headers.get('access-control-allow-origin')).toBe(WEB_ORIGIN);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('access-control-expose-headers')).toBe('X-Request-Id, X-Cache');
  });

  it('never answers with a wildcard or echoes a foreign origin', async () => {
    const res = await fetch(server.url('/healthz'), {
      headers: { origin: 'https://evil.example' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });
});

describe('request id and log', () => {
  it('returns a request id and logs one line without query, headers or cookies', async () => {
    lines.length = 0;
    const res = await fetch(server.url('/healthz?email=someone%40example.com'), {
      headers: { cookie: 'av_session=secret-session-token' },
    });
    const requestId = res.headers.get('x-request-id');

    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
    await expect
      .poll(() => lines.find((line) => line.requestId === requestId))
      .toMatchObject({
        method: 'GET',
        path: '/healthz',
        status: 200,
      });
    const logged = JSON.stringify(lines);
    expect(logged).not.toMatch(/secret-session-token|someone|example\.com|cookie/);
  });

  it('keeps a valid incoming request id and replaces an invalid one', async () => {
    const valid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    const kept = await fetch(server.url('/healthz'), { headers: { 'x-request-id': valid } });
    const replaced = await fetch(server.url('/healthz'), {
      headers: { 'x-request-id': 'injected-not-a-uuid' },
    });

    expect(kept.headers.get('x-request-id')).toBe(valid);
    expect(replaced.headers.get('x-request-id')).not.toContain('injected');
  });
});
