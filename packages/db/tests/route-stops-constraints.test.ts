import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { places, routeStops } from '../src/schema';
import { createTestCity, deleteTestCity, type TestCity } from './fixtures';
import { expectPgError } from './helpers';

// D-051: positions are checked at commit, so stops can be reordered in one transaction.
const UNIQUE_VIOLATION = '23505';
const CITY = 'test-city-stops';

const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });
let city: TestCity;
let secondPlaceId: string;

beforeAll(async () => {
  city = await createTestCity(migrator, CITY);
  const [place] = await app.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx
      .insert(places)
      .values({ tenantId: city.tenantId, slug: 'second-place' })
      .returning({ id: places.id }),
  );
  if (!place) throw new Error('Second place missing');
  secondPlaceId = place.id;
  await app.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx
      .insert(routeStops)
      .values({
        tenantId: city.tenantId,
        routeId: city.routeId,
        placeId: secondPlaceId,
        position: 2,
      }),
  );
});

afterAll(async () => {
  await deleteTestCity(migrator, CITY);
  await Promise.all([migrator.close(), app.close()]);
});

const positionOf = (placeId: string) =>
  app.withTenant({ tenantId: city.tenantId }, async (tx) => {
    const [row] = await tx
      .select({ position: routeStops.position })
      .from(routeStops)
      .where(and(eq(routeStops.routeId, city.routeId), eq(routeStops.placeId, placeId)));
    return row?.position;
  });

describe('route_stops order', () => {
  it('swaps two positions in one transaction', async () => {
    await app.withTenant({ tenantId: city.tenantId }, async (tx) => {
      await tx.execute(sql`
        UPDATE route_stops SET position = 2 WHERE place_id = ${city.placeId}`);
      await tx.execute(sql`
        UPDATE route_stops SET position = 1 WHERE place_id = ${secondPlaceId}`);
    });

    expect(await positionOf(city.placeId)).toBe(2);
    expect(await positionOf(secondPlaceId)).toBe(1);
  });

  it('still refuses two stops in the same position at commit', async () => {
    await expectPgError(
      app.withTenant({ tenantId: city.tenantId }, (tx) =>
        tx.execute(sql`UPDATE route_stops SET position = 1 WHERE route_id = ${city.routeId}`),
      ),
      UNIQUE_VIOLATION,
    );
  });

  it('refuses the same place twice in a route', async () => {
    await expectPgError(
      app.withTenant({ tenantId: city.tenantId }, (tx) =>
        tx
          .insert(routeStops)
          .values({
            tenantId: city.tenantId,
            routeId: city.routeId,
            placeId: city.placeId,
            position: 3,
          }),
      ),
      UNIQUE_VIOLATION,
    );
  });
});
