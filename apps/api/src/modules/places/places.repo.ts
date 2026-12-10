import {
  categories,
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeStops,
  routeTranslations,
  type Tx,
  zones,
} from '@andavibe/db';
import type { Locale, PlacesQuery } from '@andavibe/shared';
import { and, asc, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { mediaColumns } from '../../lib/media';

// Every query here runs inside withTenant: RLS scopes it to the city.

export type PlaceListCursor =
  | { mode: 'near'; distance: number; id: string }
  | { mode: 'default'; iconic: boolean; publishedMs: number; id: string };

function geographyPoint(point: { lat: number; lng: number }): SQL {
  // PostGIS takes longitude first.
  return sql`ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography`;
}

/** published_at in whole milliseconds, so the cursor round-trips exactly through JSON. */
const publishedMs = sql<number>`floor(extract(epoch from coalesce(${places.publishedAt}, 'epoch'::timestamptz)) * 1000)::float8`;

export async function listPublishedPlaces(
  tx: Tx,
  input: {
    query: PlacesQuery;
    locale: Locale;
    fallback: Locale;
    after?: PlaceListCursor;
  },
) {
  const { query, after } = input;
  const tr = alias(placeTranslations, 'tr');
  const trd = alias(placeTranslations, 'trd');
  const point = query.near ? geographyPoint(query.near) : null;
  // <-> uses the GiST index on location for the ordering (docs/08-escalabilidad.md).
  const distance = point ? sql<number>`(${places.location} <-> ${point})` : sql<null>`null::float8`;

  let cursorCondition: SQL | undefined;
  if (after?.mode === 'near' && point) {
    cursorCondition = sql`(${distance}, ${places.id}) > (${after.distance}, ${after.id}::uuid)`;
  } else if (after?.mode === 'default') {
    cursorCondition = sql`(${places.isIconic} < ${after.iconic}
      OR (${places.isIconic} = ${after.iconic} AND ${publishedMs} < ${after.publishedMs})
      OR (${places.isIconic} = ${after.iconic} AND ${publishedMs} = ${after.publishedMs} AND ${places.id} > ${after.id}::uuid))`;
  }

  return tx
    .select({
      id: places.id,
      slug: places.slug,
      kind: places.kind,
      location: places.location,
      isIconic: places.isIconic,
      isFree: places.isFree,
      travelMinutes: places.travelMinutes,
      publishedMs,
      distance,
      category: categories.slug,
      zone: zones.slug,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      ...mediaColumns,
    })
    .from(places)
    .innerJoin(categories, eq(categories.id, places.categoryId))
    .leftJoin(zones, and(eq(zones.tenantId, places.tenantId), eq(zones.id, places.zoneId)))
    .leftJoin(tr, and(eq(tr.placeId, places.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.placeId, places.id), eq(trd.locale, input.fallback)))
    .leftJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
    .leftJoin(media, eq(media.id, placeMedia.mediaId))
    .where(
      and(
        eq(places.status, 'published'),
        eq(places.kind, query.kind),
        query.category ? eq(categories.slug, query.category) : undefined,
        query.zone ? eq(zones.slug, query.zone) : undefined,
        query.iconic === undefined ? undefined : eq(places.isIconic, query.iconic),
        query.free === undefined ? undefined : eq(places.isFree, query.free),
        point && query.radius
          ? sql`ST_DWithin(${places.location}, ${point}, ${query.radius})`
          : undefined,
        cursorCondition,
      ),
    )
    .orderBy(
      ...(point
        ? [asc(distance), asc(places.id)]
        : [sql`${places.isIconic} desc`, sql`${publishedMs} desc`, asc(places.id)]),
    )
    .limit(query.limit + 1);
}

/** A published place of any kind, stops included: they have a public page (D-031). */
export async function findPublishedPlace(tx: Tx, slug: string) {
  const [row] = await tx
    .select({
      id: places.id,
      slug: places.slug,
      kind: places.kind,
      location: places.location,
      address: places.address,
      isIconic: places.isIconic,
      isFree: places.isFree,
      visitMinutes: places.visitMinutes,
      travelMinutes: places.travelMinutes,
      websiteUrl: places.websiteUrl,
      category: categories.slug,
      zone: zones.slug,
    })
    .from(places)
    .innerJoin(categories, eq(categories.id, places.categoryId))
    .leftJoin(zones, and(eq(zones.tenantId, places.tenantId), eq(zones.id, places.zoneId)))
    .where(and(eq(places.slug, slug), eq(places.status, 'published')));
  return row ?? null;
}

export function placeTexts(tx: Tx, placeId: string, locales: Locale[]) {
  return tx
    .select()
    .from(placeTranslations)
    .where(and(eq(placeTranslations.placeId, placeId), inArray(placeTranslations.locale, locales)));
}

export function placeMediaList(tx: Tx, placeId: string) {
  return tx
    .select({ isCover: placeMedia.isCover, ...mediaColumns })
    .from(placeMedia)
    .innerJoin(media, eq(media.id, placeMedia.mediaId))
    .where(eq(placeMedia.placeId, placeId))
    .orderBy(asc(placeMedia.position), asc(placeMedia.id));
}

/** Published routes that stop at this place. */
export function routesWithPlace(tx: Tx, placeId: string, locale: Locale, fallback: Locale) {
  const tr = alias(routeTranslations, 'tr');
  const trd = alias(routeTranslations, 'trd');
  return tx
    .selectDistinct({ slug: routes.slug, name: tr.name, defaultName: trd.name })
    .from(routeStops)
    .innerJoin(
      routes,
      and(eq(routes.tenantId, routeStops.tenantId), eq(routes.id, routeStops.routeId)),
    )
    .leftJoin(tr, and(eq(tr.routeId, routes.id), eq(tr.locale, locale)))
    .leftJoin(trd, and(eq(trd.routeId, routes.id), eq(trd.locale, fallback)))
    .where(and(eq(routeStops.placeId, placeId), eq(routes.status, 'published')))
    .orderBy(asc(routes.slug));
}
