import type { DbClient } from '@andavibe/db';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEmptyCity, createMigrator, removeEmptyCity } from '../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../tests/helpers';
import { type AppDeps, createApp } from '../app';
import { TENANT_CACHE_SECONDS, tenantCacheKey } from '../modules/tenants/tenants.service';
import { errorHandler } from './errors';
import { tenant } from './tenant';

const NOT_FOUND = { error: { code: 'not_found', message: 'No encontrado', details: [] } };

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await resetRedis(deps);
  await createEmptyCity(migrator, 'test-draft-city', 'draft');
  await createEmptyCity(migrator, 'test-paused-city', 'paused');

  // A bare route behind the middleware shows what it resolved.
  const app = express();
  app.get('/v1/:city/probe', tenant(deps), (_req, res) => {
    res.json({ data: res.locals.tenant });
  });
  app.use(errorHandler(deps.logger));
  server = await startServer(app);
});

afterAll(async () => {
  await server.close();
  await removeEmptyCity(migrator, 'test-draft-city');
  await removeEmptyCity(migrator, 'test-paused-city');
  await resetRedis(deps);
  await migrator.close();
  await closeDeps(deps);
});

describe('tenant middleware', () => {
  it('resolves an active city', async () => {
    const res = await fetch(server.url('/v1/cali/probe'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: {
        id: expect.any(String) as string,
        slug: 'cali',
        defaultLocale: 'es',
        locales: ['es', 'en'],
        timezone: 'America/Bogota',
      },
    });
  });

  it.each(['nowhere', 'test-draft-city', 'test-paused-city', 'Cali', 'cali;drop', 'ca li'])(
    'answers %s with the standard 404',
    async (city) => {
      const res = await fetch(server.url(`/v1/${encodeURIComponent(city)}/probe`));

      expect(res.status).toBe(404);
      expect(await res.json()).toEqual(NOT_FOUND);
    },
  );

  it('keeps the slug to tenant lookup 5 minutes in Redis, under a key that starts with the city', async () => {
    await deps.redis.del(tenantCacheKey('cali'));
    await fetch(server.url('/v1/cali/probe'));

    const ttl = await deps.redis.ttl('cali:tenant');

    expect(ttl).toBeGreaterThan(TENANT_CACHE_SECONDS - 5);
    expect(ttl).toBeLessThanOrEqual(TENANT_CACHE_SECONDS);
  });

  it('does not cache a missing city', async () => {
    await fetch(server.url('/v1/nowhere/probe'));

    expect(await deps.redis.exists('nowhere:tenant')).toBe(0);
  });
});

describe('tenant middleware in the app', () => {
  it('answers a nonexistent city with the standard 404 error', async () => {
    const appServer = await startServer(createApp(deps));
    try {
      const res = await fetch(appServer.url('/v1/nowhere/places'));

      expect(res.status).toBe(404);
      expect(await res.json()).toEqual(NOT_FOUND);
    } finally {
      await appServer.close();
    }
  });
});
