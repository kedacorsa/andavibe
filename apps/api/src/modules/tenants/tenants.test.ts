import type { DbClient } from '@andavibe/db';
import { tenants } from '@andavibe/db';
import { VERDE_PACIFICO } from '@andavibe/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createEmptyCity, createMigrator, removeEmptyCity } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

const SPANISH_ONLY = 'test-spanish-city';
const DRAFT = 'test-draft-config-city';

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await createEmptyCity(migrator, SPANISH_ONLY, 'active');
  await migrator.db
    .update(tenants)
    .set({ locales: ['es'] })
    .where(eq(tenants.slug, SPANISH_ONLY));
  await createEmptyCity(migrator, DRAFT, 'draft');
  server = await startServer(createApp(deps));
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeEmptyCity(migrator, SPANISH_ONLY);
  await removeEmptyCity(migrator, DRAFT);
  await migrator.close();
  await closeDeps(deps);
});

async function get(path: string) {
  const res = await fetch(server.url(path));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('GET /v1/tenants', () => {
  it('lists active cities only', async () => {
    const { status, body } = await get('/v1/tenants?limit=50');
    const slugs = (body.data as { slug: string }[]).map((city) => city.slug);

    expect(status).toBe(200);
    expect(slugs).toContain('cali');
    expect(slugs).toContain(SPANISH_ONLY);
    expect(slugs).not.toContain(DRAFT);
    expect((body.data as Record<string, unknown>[])[0]).toEqual({
      slug: expect.any(String) as string,
      name: expect.any(String) as string,
      defaultLocale: 'es',
      locales: expect.any(Array) as unknown,
    });
  });
});

describe('GET /v1/{city}', () => {
  it('returns the city configuration, theme included', async () => {
    const { status, body } = await get('/v1/cali');

    expect(status).toBe(200);
    expect(body).toEqual({
      data: {
        slug: 'cali',
        name: 'Cali',
        defaultLocale: 'es',
        locales: ['es', 'en'],
        timezone: 'America/Bogota',
        center: { lat: 3.4516, lng: -76.532 },
        defaultZoom: 12,
        theme: VERDE_PACIFICO,
      },
    });
  });

  it('answers 404 for a draft city', async () => {
    expect((await get(`/v1/${DRAFT}`)).status).toBe(404);
  });

  it('rejects a locale the city does not offer', async () => {
    const { status, body } = await get(`/v1/${SPANISH_ONLY}/zones?locale=en`);

    expect(status).toBe(400);
    expect(body).toMatchObject({
      error: { details: [{ path: 'query.locale', code: 'unsupported_locale' }] },
    });
  });
});
