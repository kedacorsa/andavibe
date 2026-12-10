import type { DbClient } from '@andavibe/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadCity, READ_CITY, removeCityWithContent } from '../../../tests/content';
import { createEmptyCity, createMigrator, removeEmptyCity } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
// The dev seed gives Cali a sample route, so the empty case uses a city of its own.
const EMPTY_CITY = 'test-routes-empty';

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await createReadCity(migrator);
  await createEmptyCity(migrator, EMPTY_CITY, 'active');
  server = await startServer(createApp(deps));
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeCityWithContent(migrator, READ_CITY);
  await removeEmptyCity(migrator, EMPTY_CITY);
  await migrator.close();
  await closeDeps(deps);
});

async function get(path: string) {
  const res = await fetch(server.url(path));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('GET /v1/{city}/routes', () => {
  it('lists published routes only, with stop count and cover', async () => {
    const { status, body } = await get(`/v1/${READ_CITY}/routes?locale=en`);

    expect(status).toBe(200);
    expect(body).toEqual({
      data: [
        {
          slug: 'city-walk',
          mode: 'walk',
          name: 'city-walk en',
          summary: 'Summary',
          durationMinutes: 120,
          distanceKm: 3.5,
          stopCount: 3,
          cover: expect.objectContaining({ publicId: 'test/read-city', alt: 'Photo' }) as unknown,
          fallback: false,
        },
      ],
      page: { nextCursor: null, limit: 20 },
    });
  });

  it('answers an empty list for a city without routes', async () => {
    expect(await get(`/v1/${EMPTY_CITY}/routes`)).toEqual({
      status: 200,
      body: { data: [], page: { nextCursor: null, limit: 20 } },
    });
  });
});

describe('GET /v1/{city}/routes/{slug}', () => {
  it('returns the stops in order, with notes that fall back to the default locale', async () => {
    const { status, body } = await get(`/v1/${READ_CITY}/routes/city-walk?locale=en`);
    const data = body.data as {
      stops: { position: number; place: { slug: string }; note: string }[];
    };

    expect(status).toBe(200);
    expect(data.stops.map((stop) => [stop.position, stop.place.slug, stop.note])).toEqual([
      [1, 'bulk-00', 'Nota 1'],
      [2, 'bulk-01', 'Nota 2'],
      [3, 'bakery-stop', 'Nota 3'],
    ]);
  });

  it('answers 404 for a draft route and for a route of another city', async () => {
    expect((await get(`/v1/${READ_CITY}/routes/hidden-walk`)).status).toBe(404);
    expect((await get('/v1/cali/routes/city-walk')).status).toBe(404);
  });
});
