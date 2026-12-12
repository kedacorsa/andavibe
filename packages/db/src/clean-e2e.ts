import { fileURLToPath } from 'node:url';
import { eq, inArray, sql } from 'drizzle-orm';
import { assertSafeToSeed } from '../seeds/seed';
import { createDbClient, type DbClient, type Tx } from './client';
import { requireEnv } from './env';
import { routes, routeStops, places, tenants, users } from './schema';

/**
 * What the Playwright walkthroughs leave behind in a local database (D-060): places,
 * stops and routes named by them, the test city, and the accounts of the web walkthrough
 * (`e2e-{time}-{project}@andavibe.test`), which delete themselves unless a run stops halfway.
 * The patterns also catch the rows of runs from before they were cleaned: "Recorrido 1794…",
 * "Uno 1795…", "Ruta de prueba …".
 */
export const E2E_CITY = 'prueba-e2e';
const PLACE_NAMES = String.raw`^(E2E .+|Recorrido \d{13}|(Uno|Dos|Tres) \d{13})$`;
const ROUTE_NAMES = String.raw`^(E2E .+|Ruta de prueba \d{13})$`;
const USER_EMAILS = String.raw`^e2e-\d{13}-[a-z]+@andavibe\.test$`;

/**
 * Deletes every user's favorites and visits in the city set on the transaction. Their own_rows
 * policy shows each user only their rows, even to the migrator, so it goes user by user. Only
 * for cleaning up local and test databases.
 */
export async function deleteUserRowsOfCity(tx: Tx): Promise<void> {
  const owners = await tx.select({ id: users.id }).from(users);
  for (const owner of owners) {
    await tx.execute(sql`select set_config('app.user_id', ${owner.id}, true)`);
    await tx.execute(sql`DELETE FROM favorites`);
    await tx.execute(sql`DELETE FROM visits`);
  }
  await tx.execute(sql`select set_config('app.user_id', '', true)`);
}

/** Tables of the test city, children first, so composite foreign keys never block. */
const CITY_TABLES = [
  'interactions_daily',
  'route_stop_translations',
  'route_stops',
  'route_translations',
  'routes',
  'place_media',
  'place_translations',
  'places',
  'media',
  'zone_translations',
  'zones',
  'memberships',
  'audit_log',
] as const;

export interface CleanResult {
  places: number;
  routes: number;
  users: number;
  cityRemoved: boolean;
}

/** Removes the walkthrough rows of every city, and the test city with all its rows. */
export async function cleanE2e(client: DbClient): Promise<CleanResult> {
  const result: CleanResult = { places: 0, routes: 0, users: 0, cityRemoved: false };
  const cities = await client.db.select({ id: tenants.id, slug: tenants.slug }).from(tenants);
  for (const city of cities) {
    await client.withTenant({ tenantId: city.id }, async (tx) => {
      if (city.slug === E2E_CITY) {
        await deleteUserRowsOfCity(tx);
        for (const table of CITY_TABLES)
          await tx.execute(sql`DELETE FROM ${sql.identifier(table)}`);
        await tx.delete(tenants).where(eq(tenants.id, city.id));
        result.cityRemoved = true;
        return;
      }
      const routeRows = await tx.execute<{ id: string }>(sql`
        SELECT DISTINCT route_id AS id FROM route_translations WHERE name ~ ${ROUTE_NAMES}`);
      const routeIds = routeRows.rows.map((row) => row.id);
      if (routeIds.length > 0) await tx.delete(routes).where(inArray(routes.id, routeIds));
      const placeRows = await tx.execute<{ id: string }>(sql`
        SELECT DISTINCT place_id AS id FROM place_translations WHERE name ~ ${PLACE_NAMES}`);
      const placeIds = placeRows.rows.map((row) => row.id);
      if (placeIds.length > 0) {
        // A walkthrough stop may sit in a route someone made by hand: it leaves that route.
        await tx.delete(routeStops).where(inArray(routeStops.placeId, placeIds));
        await tx.delete(places).where(inArray(places.id, placeIds));
      }
      result.routes += routeIds.length;
      result.places += placeIds.length;
    });
  }
  // Their favorites and visits go with them (ON DELETE CASCADE).
  const removed = await client.db
    .delete(users)
    .where(sql`${users.email} ~ ${USER_EMAILS}`)
    .returning({ id: users.id });
  result.users = removed.length;
  return result;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = requireEnv('DATABASE_MIGRATOR_URL');
  // Only ever against a local database, as the seed (D-033).
  assertSafeToSeed(process.env.NODE_ENV, url);
  const client = createDbClient(url, { max: 1 });
  try {
    const removed = await cleanE2e(client);
    const { places: placeCount, routes: routeCount, users: userCount, cityRemoved } = removed;
    process.stdout.write(
      `Borrados: ${String(placeCount)} lugares y paradas, ${String(routeCount)} rutas, ` +
        `${String(userCount)} cuentas` +
        `${cityRemoved ? `, y la ciudad ${E2E_CITY}` : ''}.\n`,
    );
  } finally {
    await client.close();
  }
}
