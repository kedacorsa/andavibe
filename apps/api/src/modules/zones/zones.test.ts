import { type DbClient, zones, zoneTranslations } from '@andavibe/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../../../tests/content';
import { createEmptyCity, createMigrator } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

const ZONE_CITY = 'test-zone-city';

interface Zone {
  slug: string;
  name: string;
  fallback: boolean;
}
interface ListBody {
  data: Zone[];
  page: { nextCursor: string | null; limit: number };
}

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await removeCityWithContent(migrator, ZONE_CITY);
  const tenantId = await createEmptyCity(migrator, ZONE_CITY, 'active');
  // Three zones; "riverside" has no English name, to test the fallback.
  await migrator.withTenant({ tenantId }, async (tx) => {
    const rows = await tx
      .insert(zones)
      .values([
        { tenantId, slug: 'hills', position: 1 },
        { tenantId, slug: 'riverside', position: 2 },
        { tenantId, slug: 'old-town', position: 3 },
      ])
      .returning({ id: zones.id, slug: zones.slug });
    const idOf = (slug: string) => rows.find((row) => row.slug === slug)?.id ?? '';
    await tx.insert(zoneTranslations).values([
      { tenantId, zoneId: idOf('hills'), locale: 'es', name: 'Lomas' },
      { tenantId, zoneId: idOf('hills'), locale: 'en', name: 'Hills' },
      { tenantId, zoneId: idOf('riverside'), locale: 'es', name: 'Ribera' },
      { tenantId, zoneId: idOf('old-town'), locale: 'es', name: 'Casco viejo' },
      { tenantId, zoneId: idOf('old-town'), locale: 'en', name: 'Old town' },
    ]);
  });
  server = await startServer(createApp(deps));
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeCityWithContent(migrator, ZONE_CITY);
  await migrator.close();
  await closeDeps(deps);
});

async function get(path: string) {
  const res = await fetch(server.url(path));
  return { res, body: (await res.json()) as ListBody };
}

describe('GET /v1/{city}/zones', () => {
  it('lists the zones of Cali in order, in the default locale', async () => {
    const { res, body } = await get('/v1/cali/zones');

    expect(res.status).toBe(200);
    expect(body.data.map((zone) => zone.name)).toEqual([
      'Norte',
      'Centro',
      'Oeste',
      'Sur',
      'Oriente',
      'Zona rural',
    ]);
  });

  it('answers in English and falls back to Spanish where a name is missing', async () => {
    const { body } = await get(`/v1/${ZONE_CITY}/zones?locale=en`);

    expect(body.data).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        slug: 'hills',
        name: 'Hills',
        fallback: false,
      },
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        slug: 'riverside',
        name: 'Ribera',
        fallback: true,
      },
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
        slug: 'old-town',
        name: 'Old town',
        fallback: false,
      },
    ]);
  });

  it('only shows the zones of the city in the path', async () => {
    const { body: cali } = await get('/v1/cali/zones');
    const { body: other } = await get(`/v1/${ZONE_CITY}/zones`);

    expect(cali.data.map((zone) => zone.slug)).not.toContain('hills');
    expect(other.data.map((zone) => zone.slug)).toEqual(['hills', 'riverside', 'old-town']);
  });

  it('pages with a cursor without repeating zones', async () => {
    const first = await get('/v1/cali/zones?limit=4');
    const cursor = first.body.page.nextCursor;
    const second = await get(`/v1/cali/zones?limit=4&cursor=${cursor ?? ''}`);

    expect(first.body.page).toEqual({ nextCursor: expect.any(String) as string, limit: 4 });
    expect(second.body.page.nextCursor).toBeNull();
    const slugs = [...first.body.data, ...second.body.data].map((zone) => zone.slug);
    expect(slugs).toEqual(['north', 'downtown', 'west', 'south', 'east', 'rural']);
  });

  it('serves the second equal request from Redis', async () => {
    const first = await get('/v1/cali/zones?locale=en');
    const second = await get('/v1/cali/zones?locale=en');

    expect(first.res.headers.get('x-cache')).toBe('MISS');
    expect(second.res.headers.get('x-cache')).toBe('HIT');
    expect(second.body).toEqual(first.body);
  });

  it('answers 404 in the standard format for a city that does not exist', async () => {
    const res = await fetch(server.url('/v1/atlantis/zones'));

    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('not_found');
  });

  it('rejects an invalid cursor with 400', async () => {
    const res = await fetch(server.url('/v1/cali/zones?cursor=not-a-cursor'));

    expect(res.status).toBe(400);
  });
});
