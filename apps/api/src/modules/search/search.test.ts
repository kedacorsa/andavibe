import type { DbClient } from '@andavibe/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createReadCity, READ_CITY, removeCityWithContent } from '../../../tests/content';
import { createMigrator } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  GENEROUS_LIMITS,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { likePattern } from './search.repo';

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

interface Result {
  type: string;
  slug: string;
  kind: string | null;
  name: string;
  fallback: boolean;
  cover: unknown;
}

async function search(query: string) {
  const res = await fetch(server.url(`/v1/${READ_CITY}/search?${query}`));
  return { status: res.status, body: (await res.json()) as { data: Result[] } };
}

describe('GET /v1/{city}/search', () => {
  it('finds a published route by part of its name, in the requested locale', async () => {
    const { status, body } = await search('q=city-walk&locale=en');

    expect(status).toBe(200);
    expect(body.data).toEqual([
      expect.objectContaining({
        type: 'route',
        slug: 'city-walk',
        kind: null,
        name: 'city-walk en',
        fallback: false,
      }),
    ]);
  });

  it('finds places of every published kind, stops included, with their cover', async () => {
    const getaway = await search('q=getaway');
    const stop = await search('q=bakery');
    const withCover = await search('q=bulk-00');

    expect(getaway.body.data.map((row) => [row.slug, row.kind])).toEqual([
      ['getaway-one', 'getaway'],
    ]);
    expect(stop.body.data.map((row) => [row.slug, row.kind])).toEqual([['bakery-stop', 'stop']]);
    expect(withCover.body.data[0]).toMatchObject({ slug: 'bulk-00', type: 'place' });
    expect(withCover.body.data[0]?.cover).toMatchObject({ publicId: 'test/read-city' });
  });

  it('never returns drafts', async () => {
    const place = await search('q=still-draft');
    const route = await search('q=hidden-walk');

    expect(place.body.data).toEqual([]);
    expect(route.body.data).toEqual([]);
  });

  it('falls back to the city locale when the name is missing', async () => {
    const { body } = await search('q=only-spanish&locale=en');

    expect(body.data).toEqual([
      expect.objectContaining({ slug: 'only-spanish', name: 'only-spanish es', fallback: true }),
    ]);
  });

  it('tolerates a small typo and puts the closest name first', async () => {
    const { body } = await search('q=getawy-one');

    expect(body.data[0]?.slug).toBe('getaway-one');
  });

  it('finds a short word with one letter missing, below the pg_trgm default of 0.6', async () => {
    // `bakry` is 0.5 alike to `bakery-stop es` (D-067).
    const { body } = await search('q=bakry');

    expect(body.data.map((result) => result.slug)).toContain('bakery-stop');
  });

  it('honors the limit across places and routes', async () => {
    const { body } = await search('q=bulk&limit=3');

    expect(body.data).toHaveLength(3);
  });

  it('treats % and _ as plain characters, not wildcards', async () => {
    const { status, body } = await search(`q=${encodeURIComponent('%_')}`);

    expect(status).toBe(200);
    expect(body.data).toEqual([]);
    expect(likePattern('50%_a\\b')).toBe('%50\\%\\_a\\\\b%');
  });

  it('rejects a query that is too short, too long or missing', async () => {
    const short = await search('q=a');
    const long = await search(`q=${'a'.repeat(81)}`);
    const missing = await search('locale=es');

    expect([short.status, long.status, missing.status]).toEqual([400, 400, 400]);
  });

  it('answers 404 for a city that does not exist', async () => {
    const res = await fetch(server.url('/v1/no-such-city/search?q=walk'));

    expect(res.status).toBe(404);
  });
});

describe('search limit', () => {
  it('answers 429 with Retry-After once an IP spends its searches', async () => {
    const limited = createTestDeps({
      rateLimits: { ...GENEROUS_LIMITS, search: { points: 2, durationSeconds: 60 } },
    });
    await resetRedis(limited);
    const app = await startServer(createApp(limited));
    try {
      const statuses: number[] = [];
      let retryAfter: string | null = null;
      for (let i = 0; i < 3; i += 1) {
        const res = await fetch(app.url(`/v1/${READ_CITY}/search?q=walk`));
        statuses.push(res.status);
        retryAfter = res.headers.get('retry-after');
      }

      expect(statuses).toEqual([200, 200, 429]);
      expect(Number(retryAfter)).toBeGreaterThan(0);
    } finally {
      await app.close();
      await closeDeps(limited);
    }
  });

  it('starts at 30 searches per minute', async () => {
    const { DEFAULT_RATE_LIMITS } = await import('../../../tests/helpers');

    expect(DEFAULT_RATE_LIMITS.search).toEqual({ points: 30, durationSeconds: 60 });
  });
});
