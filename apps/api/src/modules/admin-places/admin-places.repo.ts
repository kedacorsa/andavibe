import {
  categories,
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeStops,
  type Tx,
  zones,
} from '@andavibe/db';
import type { AdminPlacesQuery, ContentStatus, Locale } from '@andavibe/shared';
import { and, asc, desc, eq, inArray, like, or, type SQL, sql } from 'drizzle-orm';

// Every query here runs inside withTenant: RLS scopes it to the city, drafts included.
// Correlated subqueries name the outer table in plain text: in a select without joins,
// Drizzle writes ${table.id} as a bare "id", which would point to the inner table.

export type PlaceRow = typeof places.$inferSelect;
export type PlaceInsert = typeof places.$inferInsert;
export type PlaceTextsRow = typeof placeTranslations.$inferSelect;
export type PlaceTextsValues = Partial<
  Pick<
    PlaceTextsRow,
    | 'name'
    | 'summary'
    | 'whyGo'
    | 'howToGet'
    | 'whatToDo'
    | 'hoursText'
    | 'costText'
    | 'bestTime'
    | 'safetyTip'
  >
>;

export interface AdminListCursor {
  updatedMs: number;
  id: string;
}

const updatedMs = sql<number>`floor(extract(epoch from ${places.updatedAt}) * 1000)::float8`;

/** `%` and `_` typed by the editor are searched as themselves. */
function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function listPlacesForPanel(
  tx: Tx,
  input: { query: AdminPlacesQuery; after?: AdminListCursor },
) {
  const { query, after } = input;
  const es = sql`(SELECT name FROM place_translations t
    WHERE t.place_id = places.id AND t.locale = 'es')`;
  const en = sql`(SELECT name FROM place_translations t
    WHERE t.place_id = places.id AND t.locale = 'en')`;
  let search: SQL | undefined;
  if (query.q) {
    const pattern = containsPattern(query.q);
    search = sql`EXISTS (SELECT 1 FROM place_translations t
      WHERE t.place_id = places.id AND t.name ILIKE ${pattern})`;
  }
  return tx
    .select({
      id: places.id,
      slug: places.slug,
      kind: places.kind,
      status: places.status,
      publishedAt: places.publishedAt,
      updatedAt: places.updatedAt,
      updatedMs,
      nameEs: sql<string | null>`${es}`,
      nameEn: sql<string | null>`${en}`,
    })
    .from(places)
    .where(
      and(
        query.status ? eq(places.status, query.status) : undefined,
        query.kind ? eq(places.kind, query.kind) : undefined,
        search,
        after
          ? sql`(${updatedMs}, ${places.id}) < (${after.updatedMs}, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(updatedMs), desc(places.id))
    .limit(query.limit + 1);
}

export async function findPlace(tx: Tx, id: string): Promise<PlaceRow | null> {
  const [row] = await tx.select().from(places).where(eq(places.id, id));
  return row ?? null;
}

export function textsOf(tx: Tx, placeId: string) {
  return tx.select().from(placeTranslations).where(eq(placeTranslations.placeId, placeId));
}

export function mediaOf(tx: Tx, placeId: string) {
  return tx
    .select({
      mediaId: media.id,
      position: placeMedia.position,
      isCover: placeMedia.isCover,
      publicId: media.publicId,
      width: media.width,
      height: media.height,
      kind: media.kind,
      credit: media.credit,
      license: media.license,
      sourceUrl: media.sourceUrl,
      altEs: media.altEs,
      altEn: media.altEn,
    })
    .from(placeMedia)
    .innerJoin(
      media,
      and(eq(media.tenantId, placeMedia.tenantId), eq(media.id, placeMedia.mediaId)),
    )
    .where(eq(placeMedia.placeId, placeId))
    .orderBy(asc(placeMedia.position), asc(placeMedia.id));
}

/** Categories are a global catalog; a place can only use one of kind `place`. */
export async function isPlaceCategory(tx: Tx, categoryId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.kind, 'place')));
  return rows.length === 1;
}

export async function zoneExists(tx: Tx, zoneId: string): Promise<boolean> {
  const rows = await tx.select({ id: zones.id }).from(zones).where(eq(zones.id, zoneId));
  return rows.length === 1;
}

/** Slugs already used in the city that are `base` or `base-n`. */
export async function slugsLike(tx: Tx, base: string): Promise<Set<string>> {
  const rows = await tx
    .select({ slug: places.slug })
    .from(places)
    .where(or(eq(places.slug, base), like(places.slug, `${base}-%`)));
  return new Set(rows.map((row) => row.slug));
}

export async function slugTaken(tx: Tx, slug: string, exceptId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: places.id })
    .from(places)
    .where(and(eq(places.slug, slug), sql`${places.id} <> ${exceptId}::uuid`));
  return rows.length > 0;
}

export async function insertPlace(tx: Tx, values: PlaceInsert): Promise<string> {
  const [row] = await tx.insert(places).values(values).returning({ id: places.id });
  if (!row) throw new Error('Place was not saved');
  return row.id;
}

/**
 * updated_at comes from the database clock, like created_at, so the panel list orders
 * new and edited places on one clock.
 */
const databaseNow = sql`now()`;

export async function updatePlaceRow(
  tx: Tx,
  id: string,
  values: Partial<PlaceInsert>,
): Promise<void> {
  await tx
    .update(places)
    .set({ ...values, updatedAt: databaseNow })
    .where(eq(places.id, id));
}

export async function upsertTexts(
  tx: Tx,
  key: { tenantId: string; placeId: string; locale: Locale },
  values: PlaceTextsValues & { name: string },
): Promise<void> {
  await tx
    .insert(placeTranslations)
    .values({ ...key, ...values })
    .onConflictDoUpdate({
      target: [placeTranslations.tenantId, placeTranslations.placeId, placeTranslations.locale],
      set: values,
    });
}

/** The ids, among these, of media that exist in the city. */
export async function existingMedia(tx: Tx, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx.select({ id: media.id }).from(media).where(inArray(media.id, ids));
  return new Set(rows.map((row) => row.id));
}

export async function replacePlaceMedia(
  tx: Tx,
  key: { tenantId: string; placeId: string },
  items: { mediaId: string; isCover: boolean }[],
): Promise<void> {
  await tx.delete(placeMedia).where(eq(placeMedia.placeId, key.placeId));
  if (items.length === 0) return;
  await tx.insert(placeMedia).values(
    items.map((item, position) => ({
      ...key,
      mediaId: item.mediaId,
      isCover: item.isCover,
      position,
    })),
  );
}

export async function setStatus(
  tx: Tx,
  id: string,
  values: { status: ContentStatus; publishedAt?: SQL | Date; updatedBy: string },
): Promise<void> {
  await tx
    .update(places)
    .set({ ...values, updatedAt: databaseNow })
    .where(eq(places.id, id));
}

/** Keeps the date of the first publication: it orders "newest" and locks the slug. */
export const firstPublishedAt = sql`coalesce(${places.publishedAt}, now())`;

/** Whether the place is a stop of a published route, which must keep it published (D-052). */
export async function isStopOfPublishedRoute(tx: Tx, placeId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: routeStops.id })
    .from(routeStops)
    .innerJoin(routes, eq(routes.id, routeStops.routeId))
    .where(and(eq(routeStops.placeId, placeId), eq(routes.status, 'published')))
    .limit(1);
  return rows.length > 0;
}
