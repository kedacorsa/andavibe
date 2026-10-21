import { eq, sql } from 'drizzle-orm';
import type { DbClient } from '../src/client';
import { tenants } from '../src/schema';

// Children first, so composite foreign keys never block a delete.
const CITY_TABLES = [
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
    for (const table of CITY_TABLES) {
      await tx.execute(sql`DELETE FROM ${sql.identifier(table)}`);
    }
    await tx.delete(tenants).where(eq(tenants.id, tenant.id));
  });
}
