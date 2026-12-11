import { eq, sql } from 'drizzle-orm';
import type { DbClient } from '../src/client';
import { deleteUserRowsOfCity } from '../src/clean-e2e';
import { tenants } from '../src/schema';

// Children first, so composite foreign keys never block a delete.
const CITY_TABLES = [
  'favorites',
  'visits',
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

/** Removes a city and all its rows. RLS is forced, so it runs with that city set. */
export async function deleteTenant(client: DbClient, slug: string): Promise<void> {
  const [tenant] = await client.db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (!tenant) return;

  await client.withTenant({ tenantId: tenant.id }, async (tx) => {
    await deleteUserRowsOfCity(tx);
    for (const table of CITY_TABLES) {
      await tx.execute(sql`DELETE FROM ${sql.identifier(table)}`);
    }
    await tx.delete(tenants).where(eq(tenants.id, tenant.id));
  });
}

/** Every table in public with a tenant_id column, read from the catalog. */
export async function listCityTables(client: DbClient): Promise<string[]> {
  const result = await client.db.execute<{ table_name: string }>(sql`
    SELECT c.relname AS table_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ORDER BY c.relname`);
  return result.rows.map((row) => row.table_name);
}

export const DELETABLE_CITY_TABLES: readonly string[] = CITY_TABLES;

/** Asserts that a query failed in PostgreSQL with the given SQLSTATE code. */
export async function expectPgError(query: Promise<unknown>, code: string): Promise<void> {
  try {
    await query;
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    const actual = (cause as { code?: string }).code;
    if (actual !== code) {
      throw new Error(`Expected SQLSTATE ${code}, got ${String(actual)}`, { cause: error });
    }
    return;
  }
  throw new Error(`Expected SQLSTATE ${code}, but the query succeeded`);
}
