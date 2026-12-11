import { type DbClient, interactionsDaily, places, routes } from '@andavibe/db';
import { and, eq } from 'drizzle-orm';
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
  GENEROUS_LIMITS,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { dayBefore, dayIn, interactionsKey } from '../../lib/interactions';
import { createSession } from '../../lib/sessions';
import { flushInteractions } from './interactions.service';

// Task 8 of sprint 5: anonymous interactions, counted per day without who made them (D-082).

const EMAIL = 'interactions-ana@andavibe.test';
const ZONE = 'America/Bogota';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let city: ReadCity;
let cookie: string;
let placeId: string;
let routeId: string;

beforeAll(async () => {
  deps = createTestDeps({
    rateLimits: { ...GENEROUS_LIMITS, interactions: { points: 5, durationSeconds: 60 } },
  });
  migrator = createMigrator();
  city = await createReadCity(migrator);
  await migrator.withTenant({ tenantId: city.tenantId }, async (tx) => {
    const [place] = await tx
      .select({ id: places.id })
      .from(places)
      .where(eq(places.slug, 'bulk-00'));
    const [route] = await tx
      .select({ id: routes.id })
      .from(routes)
      .where(eq(routes.slug, 'city-walk'));
    placeId = place?.id ?? '';
    routeId = route?.id ?? '';
  });
  const userId = await createUser(migrator, { email: EMAIL });
  const { token } = await createSession(deps.db.db, { userId, staff: false });
  cookie = `av_session=${token}`;
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

beforeEach(async () => {
  await resetRedis(deps);
  await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx.delete(interactionsDaily).where(eq(interactionsDaily.tenantId, city.tenantId)),
  );
});

afterAll(async () => {
  await server.close();
  await removeUser(migrator, EMAIL);
  await removeCityWithContent(migrator, READ_CITY);
  await migrator.close();
  await closeDeps(deps);
});

function post(body: unknown) {
  return fetch(server.url(`/v1/${READ_CITY}/interactions`), {
    method: 'POST',
    headers: writeHeaders(csrf),
    body: JSON.stringify(body),
  });
}

const today = () => dayIn(ZONE, new Date());

async function stored() {
  return migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx
      .select({
        day: interactionsDaily.day,
        targetId: interactionsDaily.targetId,
        kind: interactionsDaily.kind,
        count: interactionsDaily.count,
      })
      .from(interactionsDaily)
      .where(eq(interactionsDaily.tenantId, city.tenantId))
      .orderBy(interactionsDaily.kind),
  );
}

describe('POST /v1/{city}/interactions', () => {
  it('answers 202 and adds to the day total, with no user or IP in Redis', async () => {
    for (const kind of ['view', 'view', 'directions']) {
      const res = await post({ targetType: 'place', targetId: placeId, kind });
      expect(res.status).toBe(202);
      expect(await res.json()).toEqual({ data: { counted: true } });
    }
    const key = interactionsKey(city.tenantId, today());
    expect(await deps.redis.hgetall(key)).toEqual({
      [`place:${placeId}:view`]: '2',
      [`place:${placeId}:directions`]: '1',
    });
    expect(await deps.redis.ttl(key)).toBeGreaterThan(24 * 60 * 60);
    expect(await deps.redis.keys('interactions:*')).toEqual([key]);
  });

  it('refuses save, unknown kinds and malformed ids with 400', async () => {
    for (const body of [
      { targetType: 'place', targetId: placeId, kind: 'save' },
      { targetType: 'place', targetId: placeId, kind: 'like' },
      { targetType: 'place', targetId: 'nope', kind: 'view' },
    ]) {
      expect((await post(body)).status).toBe(400);
    }
  });

  it('limits each IP', async () => {
    const body = { targetType: 'route', targetId: routeId, kind: 'share' };
    for (let i = 0; i < 5; i += 1) expect((await post(body)).status).toBe(202);
    const res = await post(body);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).not.toBeNull();
  });

  it('answers 404 for a city that does not exist', async () => {
    const res = await fetch(server.url('/v1/nowhere/interactions'), {
      method: 'POST',
      headers: writeHeaders(csrf),
      body: JSON.stringify({ targetType: 'place', targetId: placeId, kind: 'view' }),
    });
    expect(res.status).toBe(404);
  });
});

describe('saving counts once', () => {
  it('adds save on the first favorite only', async () => {
    for (let i = 0; i < 2; i += 1) {
      const res = await fetch(server.url(`/v1/${READ_CITY}/me/favorites/route/${routeId}`), {
        method: 'PUT',
        headers: writeHeaders(csrf, [cookie]),
        body: '{}',
      });
      expect(res.status).toBe(204);
    }
    expect(await deps.redis.hgetall(interactionsKey(city.tenantId, today()))).toEqual({
      [`route:${routeId}:save`]: '1',
    });
  });
});

describe('flush job', () => {
  it('writes today and yesterday, the same number when repeated, never lower', async () => {
    const day = today();
    const yesterday = dayBefore(day);
    await deps.redis.hset(interactionsKey(city.tenantId, day), {
      [`place:${placeId}:view`]: '3',
      [`place:${UNKNOWN}:view`]: '9',
      'not-a-field': '4',
    });
    await deps.redis.hset(interactionsKey(city.tenantId, yesterday), {
      [`route:${routeId}:share`]: '2',
    });

    await flushInteractions(deps);
    await flushInteractions(deps);
    expect(await stored()).toEqual([
      { day: yesterday, targetId: routeId, kind: 'share', count: 2 },
      { day, targetId: placeId, kind: 'view', count: 3 },
    ]);

    // Redis restarted and lost the total: the row keeps the larger number.
    await deps.redis.hset(interactionsKey(city.tenantId, day), `place:${placeId}:view`, '1');
    await flushInteractions(deps);
    const [, view] = await stored();
    expect(view?.count).toBe(3);
  });

  it('leaves the table untouched for an id of another city', async () => {
    await deps.redis.hset(interactionsKey(city.tenantId, today()), `place:${UNKNOWN}:view`, '1');
    await flushInteractions(deps);
    expect(
      await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
        tx
          .select()
          .from(interactionsDaily)
          .where(
            and(
              eq(interactionsDaily.tenantId, city.tenantId),
              eq(interactionsDaily.targetId, UNKNOWN),
            ),
          ),
      ),
    ).toEqual([]);
  });
});
