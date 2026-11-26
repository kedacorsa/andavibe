import { categories, tenants, type Tx, zones } from '@andavibe/db';
import { MAX_SHORT_LIST } from '@andavibe/shared';
import { asc, eq, sql } from 'drizzle-orm';

// Runs inside withTenant. Categories are global; zones and the city follow RLS and the id.
// Correlated subqueries name the outer table in plain text: in a select without joins,
// Drizzle writes ${table.id} as a bare "id", which would point to the inner table.

/** Place categories with their Spanish name, the language of the panel (D-040). */
export function placeCategories(tx: Tx) {
  return tx
    .select({
      id: categories.id,
      slug: categories.slug,
      name: sql<string | null>`(SELECT name FROM category_translations t
        WHERE t.category_id = categories.id AND t.locale = 'es')`,
    })
    .from(categories)
    .where(eq(categories.kind, 'place'))
    .orderBy(asc(categories.position), asc(categories.slug))
    .limit(MAX_SHORT_LIST);
}

export function cityZones(tx: Tx) {
  return tx
    .select({
      id: zones.id,
      slug: zones.slug,
      name: sql<string | null>`(SELECT name FROM zone_translations t
        WHERE t.zone_id = zones.id AND t.locale = 'es')`,
    })
    .from(zones)
    .orderBy(asc(zones.position), asc(zones.slug))
    .limit(MAX_SHORT_LIST);
}

/** The map of the city, in any status. */
export async function cityMap(tx: Tx, tenantId: string) {
  const [row] = await tx
    .select({ center: tenants.center, defaultZoom: tenants.defaultZoom })
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  return row ?? null;
}
