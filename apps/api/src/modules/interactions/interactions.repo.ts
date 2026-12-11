import { interactionsDaily, places, routes, tenants, type Database, type Tx } from '@andavibe/db';
import { inArray, sql } from 'drizzle-orm';
import type { DayCount } from '../../lib/interactions';

/** Every city with its zone: a paused city may still have counts from before. */
export function listTenantZones(db: Database) {
  return db.select({ id: tenants.id, timezone: tenants.timezone }).from(tenants);
}

/** The ids, among the given ones, that are places or routes of the city in any status. */
async function existingTargets(tx: Tx, counts: DayCount[]): Promise<Set<string>> {
  const ids = (type: 'place' | 'route') =>
    counts.filter((count) => count.targetType === type).map((count) => count.targetId);
  const placeIds = ids('place');
  const routeIds = ids('route');
  const found = [
    ...(placeIds.length
      ? await tx.select({ id: places.id }).from(places).where(inArray(places.id, placeIds))
      : []),
    ...(routeIds.length
      ? await tx.select({ id: routes.id }).from(routes).where(inArray(routes.id, routeIds))
      : []),
  ];
  return new Set(found.map((row) => row.id));
}

/**
 * Writes the day's totals. Redis holds the total so far, so the row keeps the larger of the
 * two: repeating a flush leaves the same number (D-082). Ids of nothing in the city are dropped.
 */
export async function writeDay(
  tx: Tx,
  tenantId: string,
  day: string,
  counts: DayCount[],
): Promise<number> {
  const known = await existingTargets(tx, counts);
  const rows = counts
    .filter((count) => known.has(count.targetId))
    .map((count) => ({ tenantId, day, ...count }));
  if (!rows.length) return 0;
  await tx
    .insert(interactionsDaily)
    .values(rows)
    .onConflictDoUpdate({
      target: [
        interactionsDaily.tenantId,
        interactionsDaily.day,
        interactionsDaily.targetType,
        interactionsDaily.targetId,
        interactionsDaily.kind,
      ],
      set: { count: sql`GREATEST(${interactionsDaily.count}, excluded.count)` },
    });
  return rows.length;
}
