import { randomUUID } from 'node:crypto';
import { type DbClient, places, routes } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createReadCity,
  READ_CITY,
  type ReadCity,
  removeCityWithContent,
} from '../../../tests/content';
import { createMigrator, createUser, removeUser } from '../../../tests/fixtures';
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
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { createSession } from '../../lib/sessions';

// Task 4 of sprint 5: favorites and "ya fui" (D-080).

const EMAILS = { ana: 'saved-ana@andavibe.test', beto: 'saved-beto@andavibe.test' } as const;

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let city: ReadCity;
const cookies: Record<keyof typeof EMAILS, string> = { ana: '', beto: '' };
const ids: Record<string, string> = {};

beforeAll(async () => {
  deps = createTestDeps({
    rateLimits: { ...GENEROUS_LIMITS, savedWrites: { points: 5, durationSeconds: 60 } },
  });
  migrator = createMigrator();
  city = await createReadCity(migrator);
  await migrator.withTenant({ tenantId: city.tenantId }, async (tx) => {
    for (const slug of ['bulk-00', 'bulk-01', 'getaway-one', 'still-draft', 'only-spanish']) {
      const [row] = await tx.select({ id: places.id }).from(places).where(eq(places.slug, slug));
      ids[slug] = row?.id ?? '';
    }
    for (const slug of ['city-walk', 'hidden-walk']) {
      const [row] = await tx.select({ id: routes.id }).from(routes).where(eq(routes.slug, slug));
      ids[slug] = row?.id ?? '';
    }
  });
  for (const key of Object.keys(EMAILS) as (keyof typeof EMAILS)[]) {
    const userId = await createUser(migrator, { email: EMAILS[key] });
    const { token } = await createSession(deps.db.db, { userId, staff: false });
    cookies[key] = `av_session=${token}`;
  }
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

// Every test starts with the write budget full.
beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await removeCityWithContent(migrator, READ_CITY);
  await migrator.close();
  await closeDeps(deps);
});

const base = `/v1/${READ_CITY}/me`;

function call(method: 'GET' | 'PUT' | 'DELETE', path: string, cookie: string) {
  return fetch(server.url(`${base}${path}`), {
    method,
    headers: method === 'GET' ? { cookie } : writeHeaders(csrf, [cookie]),
    body: method === 'GET' ? undefined : '{}',
  });
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

interface Page<T> {
  data: T[];
  page: { nextCursor: string | null; limit: number };
}

describe('favorites', () => {
  it('needs a session', async () => {
    const res = await fetch(server.url(`${base}/favorites`));
    expect(res.status).toBe(401);
  });

  it('saves places and routes, idempotently, and lists the latest first', async () => {
    for (const path of [
      `/favorites/place/${ids['bulk-00'] ?? ''}`,
      `/favorites/route/${ids['city-walk'] ?? ''}`,
      `/favorites/place/${ids['getaway-one'] ?? ''}`,
      `/favorites/place/${ids['getaway-one'] ?? ''}`,
    ]) {
      expect((await call('PUT', path, cookies.ana)).status).toBe(204);
    }
    const res = await call('GET', '/favorites?locale=en', cookies.ana);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await json<Page<{ type: string; slug: string; kind: string | null }>>(res);
    expect(body.data.map((item) => [item.type, item.slug, item.kind])).toEqual([
      ['place', 'getaway-one', 'getaway'],
      ['route', 'city-walk', null],
      ['place', 'bulk-00', 'place'],
    ]);
    const first = body.data[0] as unknown as { name: unknown; savedAt: unknown };
    expect(typeof first.name).toBe('string');
    expect(Number.isNaN(Date.parse(String(first.savedAt)))).toBe(false);
  });

  it('pages with a cursor across places and routes', async () => {
    const first = await json<Page<{ slug: string }>>(
      await call('GET', '/favorites?limit=2', cookies.ana),
    );
    expect(first.data.map((item) => item.slug)).toEqual(['getaway-one', 'city-walk']);
    const cursor = encodeURIComponent(first.page.nextCursor ?? '');
    const second = await json<Page<{ slug: string }>>(
      await call('GET', `/favorites?limit=2&cursor=${cursor}`, cookies.ana),
    );
    expect(second.data.map((item) => item.slug)).toEqual(['bulk-00']);
    expect(second.page.nextCursor).toBeNull();
    const bad = await call('GET', '/favorites?cursor=not-a-cursor', cookies.ana);
    expect(bad.status).toBe(400);
  });

  it('tells whether one target is saved', async () => {
    const saved = await call('GET', `/favorites/place/${ids['bulk-00'] ?? ''}`, cookies.ana);
    expect(await saved.json()).toEqual({ data: { saved: true } });
    const not = await call('GET', `/favorites/place/${ids['bulk-01'] ?? ''}`, cookies.ana);
    expect(await not.json()).toEqual({ data: { saved: false } });
  });

  it('answers 404 to unpublished, unknown or wrongly typed targets', async () => {
    for (const path of [
      `/favorites/place/${ids['still-draft'] ?? ''}`,
      `/favorites/route/${ids['hidden-walk'] ?? ''}`,
      `/favorites/place/${randomUUID()}`,
      `/favorites/route/${ids['bulk-01'] ?? ''}`,
    ]) {
      expect((await call('PUT', path, cookies.ana)).status, path).toBe(404);
    }
    expect((await call('PUT', '/favorites/event/x', cookies.ana)).status).toBe(400);
  });

  it("never shows or touches another user's favorites (D-080)", async () => {
    const list = await json<Page<unknown>>(await call('GET', '/favorites', cookies.beto));
    expect(list.data).toEqual([]);
    const state = await call('GET', `/favorites/place/${ids['bulk-00'] ?? ''}`, cookies.beto);
    expect(await state.json()).toEqual({ data: { saved: false } });
    // Beto removing the same target removes nothing of Ana's.
    expect(
      (await call('DELETE', `/favorites/place/${ids['bulk-00'] ?? ''}`, cookies.beto)).status,
    ).toBe(204);
    const still = await call('GET', `/favorites/place/${ids['bulk-00'] ?? ''}`, cookies.ana);
    expect(await still.json()).toEqual({ data: { saved: true } });
  });

  it('removes a favorite, and removing it again is fine', async () => {
    const path = `/favorites/route/${ids['city-walk'] ?? ''}`;
    expect((await call('DELETE', path, cookies.ana)).status).toBe(204);
    expect((await call('DELETE', path, cookies.ana)).status).toBe(204);
    expect(await (await call('GET', path, cookies.ana)).json()).toEqual({ data: { saved: false } });
  });
});

describe('visits ("ya fui")', () => {
  it('marks, lists, checks and unmarks a place', async () => {
    const path = `/visits/${ids['only-spanish'] ?? ''}`;
    expect((await call('PUT', path, cookies.beto)).status).toBe(204);
    expect((await call('PUT', path, cookies.beto)).status).toBe(204);
    const list = await json<Page<{ slug: string; visitedAt: string }>>(
      await call('GET', '/visits?locale=en', cookies.beto),
    );
    expect(list.data.map((item) => item.slug)).toEqual(['only-spanish']);
    expect(await (await call('GET', path, cookies.beto)).json()).toEqual({
      data: { visited: true },
    });
    expect(await (await call('GET', path, cookies.ana)).json()).toEqual({
      data: { visited: false },
    });
    expect((await call('DELETE', path, cookies.beto)).status).toBe(204);
    expect(await (await call('GET', path, cookies.beto)).json()).toEqual({
      data: { visited: false },
    });
  });

  it('answers 404 to a route id or an unpublished place', async () => {
    expect((await call('PUT', `/visits/${ids['city-walk'] ?? ''}`, cookies.beto)).status).toBe(404);
    expect((await call('PUT', `/visits/${ids['still-draft'] ?? ''}`, cookies.beto)).status).toBe(
      404,
    );
  });
});

describe('write limit', () => {
  it('answers 429 past the writes a user may make in a minute', async () => {
    expect(DEFAULT_RATE_LIMITS.savedWrites).toEqual({ points: 120, durationSeconds: 60 });
    // This file runs with 5 writes a minute, so the sixth is refused.
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      statuses.push((await call('PUT', `/visits/${ids['bulk-01'] ?? ''}`, cookies.ana)).status);
    }
    expect(statuses).toEqual([204, 204, 204, 204, 204, 429]);
    const reads = await call('GET', '/visits', cookies.ana);
    expect(reads.status).toBe(200);
  });
});
