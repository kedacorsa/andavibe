import type { DbClient } from '@andavibe/db';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  BULK_PLACES,
  createReadCity,
  READ_CITY,
  removeCityWithContent,
} from '../../../tests/content';
import { createMigrator } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

interface Place {
  slug: string;
  name: string;
  kind: string;
  isIconic: boolean;
  distanceMeters?: number;
  fallback: boolean;
  cover: { publicId: string; alt: string | null } | null;
}
interface ListBody {
  data: Place[];
  page: { nextCursor: string | null; limit: number };
}

// The five sample places of the seed (packages/db/seeds/data/cali.ts).
const SEED = [
  { slug: 'cristo-rey', en: 'Cristo Rey', lat: 3.4357, lng: -76.565 },
  { slug: 'museo-la-tertulia', en: 'La Tertulia Museum', lat: 3.4447, lng: -76.544 },
  { slug: 'la-ermita', en: 'La Ermita', lat: 3.4536, lng: -76.5326 },
  { slug: 'san-antonio', en: 'San Antonio', lat: 3.4483, lng: -76.5388 },
  { slug: 'galeria-alameda', en: 'Galería Alameda', lat: 3.4395, lng: -76.5297 },
];

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await createReadCity(migrator);
  server = await startServer(createApp(deps));
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeCityWithContent(migrator, READ_CITY);
  await migrator.close();
  await closeDeps(deps);
});

async function get(
  path: string,
): Promise<{ status: number; body: Record<string, unknown>; cache: string | null }> {
  const res = await fetch(server.url(path));
  return {
    status: res.status,
    body: (await res.json()) as Record<string, unknown>,
    cache: res.headers.get('x-cache'),
  };
}

async function list(
  path: string,
): Promise<{ status: number; body: ListBody; cache: string | null }> {
  const res = await get(path);
  return { ...res, body: res.body as unknown as ListBody };
}

async function collectAll(path: string): Promise<Place[]> {
  const items: Place[] = [];
  let cursor: string | null = null;
  do {
    const separator = path.includes('?') ? '&' : '?';
    const url: string = cursor ? `${path}${separator}cursor=${cursor}` : path;
    const { body } = await list(url);
    items.push(...body.data);
    cursor = body.page.nextCursor;
  } while (cursor);
  return items;
}

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

describe('GET /v1/{city}/places', () => {
  it('returns the sample places in English, paginated (criterion)', async () => {
    const first = await list('/v1/cali/places?locale=en&limit=2');

    expect(first.status).toBe(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.page).toEqual({ nextCursor: expect.any(String) as string, limit: 2 });

    const all = await collectAll('/v1/cali/places?locale=en&limit=2');
    expect(all.map((place) => place.name).sort()).toEqual(SEED.map((place) => place.en).sort());
    expect(all.every((place) => !place.fallback)).toBe(true);
  });

  it('orders by distance with near=3.45,-76.53, using lat,lng (criterion)', async () => {
    const origin = { lat: 3.45, lng: -76.53 };
    const { status, body } = await list('/v1/cali/places?near=3.45,-76.53');
    const expected = [...SEED]
      .sort((a, b) => haversine(origin, a) - haversine(origin, b))
      .map((place) => place.slug);

    expect(status).toBe(200);
    expect(body.data.map((place) => place.slug)).toEqual(expected);
    const distances = body.data.map((place) => place.distanceMeters ?? -1);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(distances[0]).toBeGreaterThan(0);
  });

  it('keeps the near ordering across pages', async () => {
    const all = await collectAll('/v1/cali/places?near=3.45,-76.53&limit=2');
    const single = await list('/v1/cali/places?near=3.45,-76.53&limit=50');

    expect(all.map((place) => place.slug)).toEqual(single.body.data.map((place) => place.slug));
  });

  it('filters by radius', async () => {
    const { body } = await list('/v1/cali/places?near=3.4536,-76.5326&radius=1000');

    expect(body.data.map((place) => place.slug)).toEqual(['la-ermita', 'san-antonio']);
  });

  it('caps limit=1000 at 50 (criterion)', async () => {
    const { status, body } = await list(`/v1/${READ_CITY}/places?limit=1000`);

    expect(status).toBe(200);
    expect(body.data).toHaveLength(50);
    expect(body.page.limit).toBe(50);
    expect(body.page.nextCursor).not.toBeNull();
  });

  it('pages through every published place of kind place, without stops, drafts or getaways', async () => {
    const all = await collectAll(`/v1/${READ_CITY}/places?limit=50`);
    const slugs = all.map((place) => place.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toHaveLength(BULK_PLACES + 1);
    expect(slugs).toContain('only-spanish');
    expect(slugs).not.toContain('still-draft');
    expect(slugs).not.toContain('bakery-stop');
    expect(slugs).not.toContain('getaway-one');
  });

  it('lists getaways with kind=getaway', async () => {
    const { body } = await list(`/v1/${READ_CITY}/places?kind=getaway`);

    expect(body.data.map((place) => place.slug)).toEqual(['getaway-one']);
  });

  it('puts iconic places first and filters by iconic, category and zone', async () => {
    const iconic = await list('/v1/cali/places?iconic=true');
    const museums = await list('/v1/cali/places?category=museum');
    const downtown = await list('/v1/cali/places?zone=downtown');
    const free = await list('/v1/cali/places?free=false');

    expect(iconic.body.data).toHaveLength(5);
    expect(museums.body.data.map((place) => place.slug)).toEqual(['museo-la-tertulia']);
    expect(downtown.body.data.map((place) => place.slug).sort()).toEqual([
      'galeria-alameda',
      'la-ermita',
    ]);
    expect(free.body.data.map((place) => place.slug).sort()).toEqual([
      'cristo-rey',
      'museo-la-tertulia',
    ]);
  });

  it('falls back to the default locale and says so', async () => {
    const all = await collectAll(`/v1/${READ_CITY}/places?locale=en&limit=50`);
    const spanishOnly = all.find((place) => place.slug === 'only-spanish');
    const bilingual = all.find((place) => place.slug === 'bulk-00');

    expect(spanishOnly).toMatchObject({ name: 'only-spanish es', fallback: true });
    expect(bilingual).toMatchObject({ name: 'bulk-00 en', fallback: false });
    expect(bilingual?.cover).toMatchObject({ publicId: 'test/read-city', alt: 'Photo' });
  });

  it('answers the second identical request from Redis (criterion)', async () => {
    const first = await list('/v1/cali/places?locale=en');
    await migrator.withTenant({ tenantId: await caliId() }, (tx) =>
      tx.execute(
        sql`UPDATE place_translations SET name = 'Changed' WHERE locale = 'en' AND name = 'Cristo Rey'`,
      ),
    );
    try {
      const second = await list('/v1/cali/places?locale=en');

      expect(first.cache).toBe('MISS');
      expect(second.cache).toBe('HIT');
      expect(second.body).toEqual(first.body);
      // Under the city's content version (D-043).
      expect(await deps.redis.keys('cali:en:c*:places:*')).toHaveLength(1);
    } finally {
      await migrator.withTenant({ tenantId: await caliId() }, (tx) =>
        tx.execute(
          sql`UPDATE place_translations SET name = 'Cristo Rey' WHERE locale = 'en' AND name = 'Changed'`,
        ),
      );
    }
  });

  it.each([
    ['an invalid cursor', '/v1/cali/places?cursor=not-a-cursor'],
    ['a cursor from the other ordering', '/v1/cali/places?near=3.45,-76.53&cursor=placeholder'],
    ['a malformed near', '/v1/cali/places?near=3.45'],
    ['radius without near', '/v1/cali/places?radius=10'],
    ['an unknown kind', '/v1/cali/places?kind=stop'],
    ['an unknown locale', '/v1/cali/places?locale=fr'],
  ])('answers %s with 400 and no internals', async (_case, path) => {
    let url = path;
    if (url.includes('placeholder')) {
      const page = await list('/v1/cali/places?limit=1');
      url = url.replace('placeholder', page.body.page.nextCursor ?? '');
    }
    const res = await fetch(server.url(url));
    const text = await res.text();

    expect(res.status).toBe(400);
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'validation_failed' } });
    expect(text).not.toMatch(/select|from|postgres|stack/i);
  });
});

describe('GET /v1/{city}/places/{slug}', () => {
  it('returns the full page with photos and the routes that include it', async () => {
    const { status, body } = await get(`/v1/${READ_CITY}/places/bulk-00?locale=en`);

    expect(status).toBe(200);
    expect(body.data).toMatchObject({
      slug: 'bulk-00',
      name: 'bulk-00 en',
      summary: 'Summary en',
      media: [{ publicId: 'test/read-city', isCover: true, alt: 'Photo' }],
      routes: [{ slug: 'city-walk', name: 'city-walk en' }],
      fallback: false,
    });
  });

  it('shows a published stop, but not a draft', async () => {
    expect((await get(`/v1/${READ_CITY}/places/bakery-stop`)).status).toBe(200);
    expect((await get(`/v1/${READ_CITY}/places/still-draft`)).status).toBe(404);
  });

  it('answers 404 for a place of another city', async () => {
    const res = await get('/v1/cali/places/bulk-00');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: 'not_found' } });
  });

  it('keeps the page 1 hour in Redis under city:locale:version:place:slug', async () => {
    await get('/v1/cali/places/cristo-rey?locale=en');
    const [key] = await deps.redis.keys('cali:en:c*:place:cristo-rey');

    expect(await deps.redis.ttl(key ?? 'missing')).toBeGreaterThan(3500);
  });
});

describe('a failing database', () => {
  it('answers 500 without SQL or traces (criterion)', async () => {
    const broken = createTestDeps();
    broken.db = {
      ...broken.db,
      withTenant: () =>
        Promise.reject(new Error('relation "places" does not exist: SELECT * FROM places')),
    };
    const brokenServer = await startServer(createApp(broken));
    try {
      await resetRedis(broken);
      const res = await fetch(brokenServer.url('/v1/cali/places'));
      const text = await res.text();

      expect(res.status).toBe(500);
      expect(JSON.parse(text)).toEqual({
        error: { code: 'internal_error', message: 'Ocurrió un error inesperado', details: [] },
      });
      expect(text).not.toMatch(/relation|SELECT|places"/);
    } finally {
      await brokenServer.close();
      await closeDeps(broken);
    }
  });
});

async function caliId(): Promise<string> {
  const rows = await migrator.db.execute<{ id: string }>(
    sql`SELECT id FROM tenants WHERE slug = 'cali'`,
  );
  const id = rows.rows[0]?.id;
  if (!id) throw new Error('cali missing');
  return id;
}
