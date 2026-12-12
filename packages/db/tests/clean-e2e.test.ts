import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanE2e, E2E_CITY } from '../src/clean-e2e';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import {
  places,
  placeTranslations,
  routes,
  routeStops,
  routeTranslations,
  tenants,
  users,
} from '../src/schema';
import { createTestCity, deleteTestCity, type TestCity } from './fixtures';

// D-060: the cleanup of the walkthroughs removes their rows and nothing else.

const CITY = 'test-city-clean-e2e';
const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
let city: TestCity;

async function addPlace(name: string): Promise<string> {
  return migrator.withTenant({ tenantId: city.tenantId }, async (tx) => {
    const [row] = await tx
      .insert(places)
      .values({ tenantId: city.tenantId, slug: name.toLowerCase().replaceAll(' ', '-') })
      .returning({ id: places.id });
    if (!row) throw new Error('Place missing');
    await tx
      .insert(placeTranslations)
      .values({ tenantId: city.tenantId, placeId: row.id, locale: 'es', name });
    return row.id;
  });
}

beforeAll(async () => {
  city = await createTestCity(migrator, CITY);
  await createTestCity(migrator, E2E_CITY);
});

afterAll(async () => {
  await deleteTestCity(migrator, CITY);
  await deleteTestCity(migrator, E2E_CITY);
  await migrator.close();
});

describe('cleanE2e', () => {
  it('removes walkthrough places, stops, routes and the test city, and keeps the rest', async () => {
    const e2ePlace = await addPlace('E2E Recorrido 1795000000000');
    const oldPlace = await addPlace('Recorrido 1794000000000');
    const oldStop = await addPlace('Uno 1795000000000');
    const kept = await addPlace('Recorrido por el centro');
    const e2eRoute = await migrator.withTenant({ tenantId: city.tenantId }, async (tx) => {
      const [route] = await tx
        .insert(routes)
        .values({ tenantId: city.tenantId, slug: 'e2e-ruta', mode: 'walk' })
        .returning({ id: routes.id });
      if (!route) throw new Error('Route missing');
      await tx.insert(routeTranslations).values({
        tenantId: city.tenantId,
        routeId: route.id,
        locale: 'es',
        name: 'E2E Ruta 1795000000000',
      });
      // A walkthrough stop inside the route of the fixture, made "by hand".
      await tx
        .insert(routeStops)
        .values({ tenantId: city.tenantId, routeId: city.routeId, placeId: oldStop, position: 2 });
      return route.id;
    });

    const result = await cleanE2e(migrator);
    const left = await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
      tx.select({ id: places.id }).from(places),
    );
    const leftRoutes = await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
      tx.select({ id: routes.id }).from(routes),
    );
    const testCity = await migrator.db.select().from(tenants).where(eq(tenants.slug, E2E_CITY));

    expect(result).toMatchObject({ cityRemoved: true });
    const ids = left.map((row) => row.id);
    expect(ids).toContain(kept);
    expect(ids).toContain(city.placeId);
    for (const gone of [e2ePlace, oldPlace, oldStop]) expect(ids).not.toContain(gone);
    expect(leftRoutes.map((row) => row.id)).toEqual([city.routeId]);
    expect(leftRoutes.map((row) => row.id)).not.toContain(e2eRoute);
    expect(testCity).toEqual([]);
  });

  it('removes the accounts of the web walkthrough and no other', async () => {
    const emails = {
      gone: 'e2e-1795000000000-mobile@andavibe.test',
      kept: 'e2e-cuenta@andavibe.test',
    };
    await migrator.db
      .insert(users)
      .values(Object.values(emails).map((email) => ({ email, name: 'E2E' })));

    const result = await cleanE2e(migrator);
    const left = await migrator.db
      .select({ email: users.email })
      .from(users)
      .where(inArray(users.email, Object.values(emails)));
    await migrator.db.delete(users).where(eq(users.email, emails.kept));

    expect(result.users).toBe(1);
    expect(left.map((row) => row.email)).toEqual([emails.kept]);
  });
});
