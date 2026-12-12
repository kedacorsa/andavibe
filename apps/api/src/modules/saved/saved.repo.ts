import {
  favorites,
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeTranslations,
  type Tx,
  visits,
} from '@andavibe/db';
import type { FavoriteType, Locale } from '@andavibe/shared';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import { type AnyPgColumn, alias } from 'drizzle-orm/pg-core';
import { mediaColumns } from '../../lib/media';

// Every query here runs inside withTenant with the session's user: tenant_isolation keeps it to
// the city and own_rows to the user's rows, so another user's ids never match (D-080).

/** Keyset cursor of the lists: when it was saved, in whole milliseconds, and the row id. */
export interface SavedCursor {
  ms: number;
  id: string;
}

interface ListInput {
  locale: Locale;
  fallback: Locale;
  after?: SavedCursor;
  limit: number;
}

const msOf = (column: AnyPgColumn) =>
  sql<number>`floor(extract(epoch from ${column}) * 1000)::float8`;

function olderThan(time: AnyPgColumn, id: AnyPgColumn, after?: SavedCursor): SQL | undefined {
  return after ? sql`(${msOf(time)}, ${id}) < (${after.ms}, ${after.id}::uuid)` : undefined;
}

/** Saved places that are still published, the latest first. */
export async function listFavoritePlaces(tx: Tx, input: ListInput) {
  const tr = alias(placeTranslations, 'tr');
  const trd = alias(placeTranslations, 'trd');
  return tx
    .select({
      rowId: favorites.id,
      at: favorites.createdAt,
      ms: msOf(favorites.createdAt),
      id: places.id,
      slug: places.slug,
      kind: places.kind,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      ...mediaColumns,
    })
    .from(favorites)
    .innerJoin(
      places,
      and(eq(places.tenantId, favorites.tenantId), eq(places.id, favorites.targetId)),
    )
    .leftJoin(tr, and(eq(tr.placeId, places.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.placeId, places.id), eq(trd.locale, input.fallback)))
    .leftJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
    .leftJoin(media, eq(media.id, placeMedia.mediaId))
    .where(
      and(
        eq(favorites.targetType, 'place'),
        eq(places.status, 'published'),
        olderThan(favorites.createdAt, favorites.id, input.after),
      ),
    )
    .orderBy(desc(msOf(favorites.createdAt)), desc(favorites.id))
    .limit(input.limit + 1);
}

/** Saved routes that are still published, the latest first. */
export async function listFavoriteRoutes(tx: Tx, input: ListInput) {
  const tr = alias(routeTranslations, 'tr');
  const trd = alias(routeTranslations, 'trd');
  return tx
    .select({
      rowId: favorites.id,
      at: favorites.createdAt,
      ms: msOf(favorites.createdAt),
      id: routes.id,
      slug: routes.slug,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      ...mediaColumns,
    })
    .from(favorites)
    .innerJoin(
      routes,
      and(eq(routes.tenantId, favorites.tenantId), eq(routes.id, favorites.targetId)),
    )
    .leftJoin(tr, and(eq(tr.routeId, routes.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.routeId, routes.id), eq(trd.locale, input.fallback)))
    .leftJoin(media, and(eq(media.tenantId, routes.tenantId), eq(media.id, routes.coverMediaId)))
    .where(
      and(
        eq(favorites.targetType, 'route'),
        eq(routes.status, 'published'),
        olderThan(favorites.createdAt, favorites.id, input.after),
      ),
    )
    .orderBy(desc(msOf(favorites.createdAt)), desc(favorites.id))
    .limit(input.limit + 1);
}

/** Places marked "ya fui" that are still published, the latest first. */
export async function listVisitedPlaces(tx: Tx, input: ListInput) {
  const tr = alias(placeTranslations, 'tr');
  const trd = alias(placeTranslations, 'trd');
  return tx
    .select({
      rowId: visits.id,
      at: visits.visitedAt,
      ms: msOf(visits.visitedAt),
      id: places.id,
      slug: places.slug,
      kind: places.kind,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      ...mediaColumns,
    })
    .from(visits)
    .innerJoin(places, and(eq(places.tenantId, visits.tenantId), eq(places.id, visits.placeId)))
    .leftJoin(tr, and(eq(tr.placeId, places.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.placeId, places.id), eq(trd.locale, input.fallback)))
    .leftJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
    .leftJoin(media, eq(media.id, placeMedia.mediaId))
    .where(and(eq(places.status, 'published'), olderThan(visits.visitedAt, visits.id, input.after)))
    .orderBy(desc(msOf(visits.visitedAt)), desc(visits.id))
    .limit(input.limit + 1);
}

/** Whether a place or route is published in this city: only those can be saved. */
export async function isPublished(tx: Tx, type: FavoriteType, id: string): Promise<boolean> {
  const table = type === 'place' ? places : routes;
  const rows = await tx
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, id), eq(table.status, 'published')));
  return rows.length === 1;
}

export async function isFavorite(tx: Tx, type: FavoriteType, id: string): Promise<boolean> {
  const rows = await tx
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(eq(favorites.targetType, type), eq(favorites.targetId, id)));
  return rows.length === 1;
}

/** Saves a favorite. True only the first time; saving again changes nothing. */
export async function addFavorite(
  tx: Tx,
  values: { tenantId: string; userId: string; type: FavoriteType; id: string },
): Promise<boolean> {
  const rows = await tx
    .insert(favorites)
    .values({
      tenantId: values.tenantId,
      userId: values.userId,
      targetType: values.type,
      targetId: values.id,
    })
    .onConflictDoNothing()
    .returning({ id: favorites.id });
  return rows.length === 1;
}

export async function removeFavorite(tx: Tx, type: FavoriteType, id: string): Promise<void> {
  await tx.delete(favorites).where(and(eq(favorites.targetType, type), eq(favorites.targetId, id)));
}

export async function isVisited(tx: Tx, placeId: string): Promise<boolean> {
  const rows = await tx.select({ id: visits.id }).from(visits).where(eq(visits.placeId, placeId));
  return rows.length === 1;
}

export async function addVisit(
  tx: Tx,
  values: { tenantId: string; userId: string; placeId: string },
): Promise<void> {
  await tx.insert(visits).values(values).onConflictDoNothing();
}

export async function removeVisit(tx: Tx, placeId: string): Promise<void> {
  await tx.delete(visits).where(eq(visits.placeId, placeId));
}
