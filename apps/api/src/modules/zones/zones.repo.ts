import { type Tx, zones, zoneTranslations } from '@andavibe/db';
import type { Locale } from '@andavibe/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

export interface ZoneCursor {
  position: number;
  id: string;
}

/** Zones of the city the transaction is scoped to. */
export function listZones(
  tx: Tx,
  input: { locale: Locale; fallback: Locale; after?: ZoneCursor; limit: number },
) {
  const tr = alias(zoneTranslations, 'tr');
  const trd = alias(zoneTranslations, 'trd');
  return tx
    .select({
      id: zones.id,
      slug: zones.slug,
      position: zones.position,
      name: tr.name,
      defaultName: trd.name,
    })
    .from(zones)
    .leftJoin(tr, and(eq(tr.zoneId, zones.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.zoneId, zones.id), eq(trd.locale, input.fallback)))
    .where(
      input.after
        ? sql`(${zones.position}, ${zones.id}) > (${input.after.position}, ${input.after.id}::uuid)`
        : undefined,
    )
    .orderBy(asc(zones.position), asc(zones.id))
    .limit(input.limit + 1);
}
