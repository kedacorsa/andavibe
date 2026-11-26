import { type Tx, zones, zoneTranslations } from '@andavibe/db';
import { type Locale, MAX_SHORT_LIST } from '@andavibe/shared';
import { asc, eq, sql } from 'drizzle-orm';

// Every query here runs inside withTenant: RLS scopes it to the city.
// Correlated subqueries name the outer table in plain text: in a select without joins,
// Drizzle writes ${table.id} as a bare "id", which would point to the inner table.

const nameIn = (locale: Locale) => sql<string | null>`(SELECT name FROM zone_translations t
  WHERE t.zone_id = zones.id AND t.locale = ${locale})`;

const zoneColumns = {
  id: zones.id,
  slug: zones.slug,
  position: zones.position,
  nameEs: nameIn('es'),
  nameEn: nameIn('en'),
};

/** The zones of the city, in their order, up to the short-list cap (D-062). */
export function listAllZones(tx: Tx) {
  return tx
    .select(zoneColumns)
    .from(zones)
    .orderBy(asc(zones.position), asc(zones.slug))
    .limit(MAX_SHORT_LIST);
}

export async function findZone(tx: Tx, id: string) {
  const [row] = await tx.select(zoneColumns).from(zones).where(eq(zones.id, id));
  return row ?? null;
}

export async function insertZone(
  tx: Tx,
  values: { tenantId: string; slug: string; position: number },
): Promise<string> {
  const [row] = await tx.insert(zones).values(values).returning({ id: zones.id });
  if (!row) throw new Error('Zone was not saved');
  return row.id;
}

export async function updateZoneRow(
  tx: Tx,
  id: string,
  values: { slug?: string; position?: number },
): Promise<void> {
  await tx
    .update(zones)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(zones.id, id));
}

export async function upsertZoneName(
  tx: Tx,
  key: { tenantId: string; zoneId: string; locale: Locale },
  name: string,
): Promise<void> {
  await tx
    .insert(zoneTranslations)
    .values({ ...key, name })
    .onConflictDoUpdate({
      target: [zoneTranslations.tenantId, zoneTranslations.zoneId, zoneTranslations.locale],
      set: { name, updatedAt: sql`now()` },
    });
}
