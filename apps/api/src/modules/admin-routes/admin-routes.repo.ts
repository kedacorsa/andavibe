import {
  media,
  places,
  routes,
  routeStops,
  routeStopTranslations,
  routeTranslations,
  type Tx,
} from '@andavibe/db';
import type { AdminRoutesQuery, ContentStatus, Locale } from '@andavibe/shared';
import { and, asc, desc, eq, inArray, like, notInArray, or, type SQL, sql } from 'drizzle-orm';

// Every query here runs inside withTenant: RLS scopes it to the city, drafts included.
// Correlated subqueries name the outer table in plain text: in a select without joins,
// Drizzle writes ${table.id} as a bare "id", which would point to the inner table.

export type RouteRow = typeof routes.$inferSelect;
export type RouteInsert = typeof routes.$inferInsert;
export type RouteTextsValues = Partial<
  Pick<typeof routeTranslations.$inferSelect, 'name' | 'summary' | 'description'>
>;

export interface AdminListCursor {
  updatedMs: number;
  id: string;
}

const updatedMs = sql<number>`floor(extract(epoch from ${routes.updatedAt}) * 1000)::float8`;

/** updated_at comes from the database clock, as in places. */
const databaseNow = sql`now()`;

/** `%` and `_` typed by the editor are searched as themselves. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function listRoutesForPanel(
  tx: Tx,
  input: { query: AdminRoutesQuery; after?: AdminListCursor },
) {
  const { query, after } = input;
  const nameIn = (locale: Locale) => sql<string | null>`(SELECT name FROM route_translations t
    WHERE t.route_id = routes.id AND t.locale = ${locale})`;
  let search: SQL | undefined;
  if (query.q) {
    search = sql`EXISTS (SELECT 1 FROM route_translations t
      WHERE t.route_id = routes.id AND t.name ILIKE ${containsPattern(query.q)})`;
  }
  return tx
    .select({
      id: routes.id,
      slug: routes.slug,
      status: routes.status,
      mode: routes.mode,
      publishedAt: routes.publishedAt,
      updatedAt: routes.updatedAt,
      updatedMs,
      nameEs: nameIn('es'),
      nameEn: nameIn('en'),
      stopCount: sql<number>`(SELECT count(*)::int FROM route_stops s
        WHERE s.route_id = routes.id)`,
    })
    .from(routes)
    .where(
      and(
        query.status ? eq(routes.status, query.status) : undefined,
        search,
        after
          ? sql`(${updatedMs}, ${routes.id}) < (${after.updatedMs}, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(updatedMs), desc(routes.id))
    .limit(query.limit + 1);
}

export async function findRoute(tx: Tx, id: string): Promise<RouteRow | null> {
  const [row] = await tx.select().from(routes).where(eq(routes.id, id));
  return row ?? null;
}

export function routeTextsOf(tx: Tx, routeId: string) {
  return tx.select().from(routeTranslations).where(eq(routeTranslations.routeId, routeId));
}

export async function coverOf(tx: Tx, mediaId: string | null) {
  if (!mediaId) return null;
  const [row] = await tx
    .select({
      mediaId: media.id,
      publicId: media.publicId,
      kind: media.kind,
      credit: media.credit,
      altEs: media.altEs,
      altEn: media.altEn,
    })
    .from(media)
    .where(eq(media.id, mediaId));
  return row ?? null;
}

/** The stops of a route in order, with their place and their notes. */
export async function stopsOf(tx: Tx, routeId: string) {
  const rows = await tx
    .select({
      id: routeStops.id,
      position: routeStops.position,
      placeId: places.id,
      slug: places.slug,
      kind: places.kind,
      status: places.status,
      location: places.location,
      nameEs: sql<string | null>`(SELECT name FROM place_translations t
        WHERE t.place_id = places.id AND t.locale = 'es')`,
    })
    .from(routeStops)
    .innerJoin(
      places,
      and(eq(places.tenantId, routeStops.tenantId), eq(places.id, routeStops.placeId)),
    )
    .where(eq(routeStops.routeId, routeId))
    .orderBy(asc(routeStops.position));
  const notes =
    rows.length === 0
      ? []
      : await tx
          .select({
            stopId: routeStopTranslations.stopId,
            locale: routeStopTranslations.locale,
            note: routeStopTranslations.note,
          })
          .from(routeStopTranslations)
          .where(
            inArray(
              routeStopTranslations.stopId,
              rows.map((row) => row.id),
            ),
          );
  return rows.map((row) => ({ ...row, notes: notes.filter((note) => note.stopId === row.id) }));
}

/** Slugs already used in the city that are `base` or `base-n`. */
export async function routeSlugsLike(tx: Tx, base: string): Promise<Set<string>> {
  const rows = await tx
    .select({ slug: routes.slug })
    .from(routes)
    .where(or(eq(routes.slug, base), like(routes.slug, `${base}-%`)));
  return new Set(rows.map((row) => row.slug));
}

export async function routeSlugTaken(tx: Tx, slug: string, exceptId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: routes.id })
    .from(routes)
    .where(and(eq(routes.slug, slug), sql`${routes.id} <> ${exceptId}::uuid`));
  return rows.length > 0;
}

export async function insertRoute(tx: Tx, values: RouteInsert): Promise<string> {
  const [row] = await tx.insert(routes).values(values).returning({ id: routes.id });
  if (!row) throw new Error('Route was not saved');
  return row.id;
}

export async function updateRouteRow(
  tx: Tx,
  id: string,
  values: Omit<Partial<RouteInsert>, 'publishedAt' | 'status'> & {
    publishedAt?: SQL | Date;
    status?: ContentStatus;
  },
): Promise<void> {
  await tx
    .update(routes)
    .set({ ...values, updatedAt: databaseNow })
    .where(eq(routes.id, id));
}

/** Keeps the date of the first publication, as in places. */
export const firstPublishedAt = sql`coalesce(${routes.publishedAt}, now())`;

export async function upsertRouteTexts(
  tx: Tx,
  key: { tenantId: string; routeId: string; locale: Locale },
  values: RouteTextsValues & { name: string },
): Promise<void> {
  await tx
    .insert(routeTranslations)
    .values({ ...key, ...values })
    .onConflictDoUpdate({
      target: [routeTranslations.tenantId, routeTranslations.routeId, routeTranslations.locale],
      set: values,
    });
}

export async function mediaExists(tx: Tx, mediaId: string): Promise<boolean> {
  const rows = await tx.select({ id: media.id }).from(media).where(eq(media.id, mediaId));
  return rows.length === 1;
}

/** Among these ids, the places of the city that are not archived. */
export async function usablePlaces(tx: Tx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx
    .select({ id: places.id })
    .from(places)
    .where(and(inArray(places.id, ids), sql`${places.status} <> 'archived'`));
  return new Set(rows.map((row) => row.id));
}

export interface StopInput {
  placeId: string;
  note: Partial<Record<Locale, string | null | undefined>>;
}

/**
 * Replaces the ordered stops. Rows of places that stay keep their id and notes and only
 * move; the position constraint is checked at commit, so the moves never clash (D-051).
 */
export async function replaceStops(
  tx: Tx,
  key: { tenantId: string; routeId: string },
  items: StopInput[],
): Promise<void> {
  const placeIds = items.map((item) => item.placeId);
  await tx
    .delete(routeStops)
    .where(
      placeIds.length === 0
        ? eq(routeStops.routeId, key.routeId)
        : and(eq(routeStops.routeId, key.routeId), notInArray(routeStops.placeId, placeIds)),
    );
  const kept = await tx
    .select({ id: routeStops.id, placeId: routeStops.placeId })
    .from(routeStops)
    .where(eq(routeStops.routeId, key.routeId));
  const idOf = new Map(kept.map((row) => [row.placeId, row.id]));

  for (const [index, item] of items.entries()) {
    const position = index + 1;
    let stopId = idOf.get(item.placeId);
    if (stopId) {
      await tx
        .update(routeStops)
        .set({ position, updatedAt: databaseNow })
        .where(eq(routeStops.id, stopId));
    } else {
      const [row] = await tx
        .insert(routeStops)
        .values({ ...key, placeId: item.placeId, position })
        .returning({ id: routeStops.id });
      if (!row) throw new Error('Stop was not saved');
      stopId = row.id;
    }
    await saveNotes(tx, { tenantId: key.tenantId, stopId }, item.note);
  }
}

/** A sent note is written; an empty one is removed; one not sent stays as it is. */
async function saveNotes(
  tx: Tx,
  key: { tenantId: string; stopId: string },
  note: StopInput['note'],
): Promise<void> {
  for (const locale of Object.keys(note) as Locale[]) {
    const text = note[locale];
    if (text === undefined) continue;
    if (text === null) {
      await tx
        .delete(routeStopTranslations)
        .where(
          and(
            eq(routeStopTranslations.stopId, key.stopId),
            eq(routeStopTranslations.locale, locale),
          ),
        );
      continue;
    }
    await tx
      .insert(routeStopTranslations)
      .values({ ...key, locale, note: text })
      .onConflictDoUpdate({
        target: [
          routeStopTranslations.tenantId,
          routeStopTranslations.stopId,
          routeStopTranslations.locale,
        ],
        set: { note: text, updatedAt: databaseNow },
      });
  }
}
