import type { DbClient } from '@andavibe/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDeps, createTestDeps, type RunningServer, startServer } from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

describe('service routes', () => {
  let deps: AppDeps;
  let server: RunningServer;

  beforeAll(async () => {
    deps = createTestDeps();
    server = await startServer(createApp(deps));
  });

  afterAll(async () => {
    await server.close();
    await closeDeps(deps);
  });

  it('GET / answers with the service name in the standard format', async () => {
    const res = await fetch(server.url('/'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { name: 'andavibe-api' } });
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('GET /healthz answers while the process lives', async () => {
    const res = await fetch(server.url('/healthz'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: 'ok' } });
  });

  it('GET /readyz answers when the database and Redis respond', async () => {
    const res = await fetch(server.url('/readyz'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: 'ok' } });
  });
});

describe('GET /readyz with a broken dependency', () => {
  it('answers 503 without leaking the failure', async () => {
    const deps = createTestDeps();
    const brokenDb: DbClient = {
      ...deps.db,
      ping: () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.5:5432 SELECT 1')),
    };
    const server = await startServer(createApp({ ...deps, db: brokenDb }));
    try {
      const res = await fetch(server.url('/readyz'));
      const body = await res.text();

      expect(res.status).toBe(503);
      expect(JSON.parse(body)).toEqual({
        error: { code: 'unavailable', message: 'Servicio no disponible', details: [] },
      });
      expect(body).not.toMatch(/ECONNREFUSED|SELECT|5432/);
    } finally {
      await server.close();
      await closeDeps(deps);
    }
  });
});
