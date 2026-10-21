import {
  media,
  places,
  placeTranslations,
  routes,
  routeStops,
  routeStopTranslations,
  routeTranslations,
  type Tx,
} from '@andavibe/db';
import type { Locale } from '@andavibe/shared';
import { and, asc, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { mediaColumns } from '../../lib/media';

// Every query here runs inside withTenant: RLS scopes it to the city.

export interface RouteListCursor {
  publishedMs: number;
  id: string;
}

const publishedMs = sql<number>`floor(extract(epoch from coalesce(${routes.publishedAt}, 'epoch'::timestamptz)) * 1000)::float8`;

const stopCount = sql<number>`(select count(*) from ${routeStops} where ${routeStops.routeId} = ${routes.id})::int`;

// Texts in the requested locale (tr) and in the city's default locale (trd).
const tr = alias(routeTranslations, 'tr');
const trd = alias(routeTranslations, 'trd');

const columns = {
  id: routes.id,
  slug: routes.slug,
  mode: routes.mode,
  durationMinutes: routes.durationMinutes,
  distanceKm: routes.distanceKm,
  publishedMs,
  stopCount,
  name: tr.name,
  summary: tr.summary,
  description: tr.description,
  defaultName: trd.name,
  defaultSummary: trd.summary,
  defaultDescription: trd.description,
  ...mediaColumns,
};

/** Published routes, newest first. */
export function listPublishedRoutes(
  tx: Tx,
  input: { locale: Locale; fallback: Locale; after?: RouteListCursor; limit: number },
) {
  let cursorCondition: SQL | undefined;
  if (input.after) {
    cursorCondition = sql`(${publishedMs} < ${input.after.publishedMs}
      OR (${publishedMs} = ${input.after.publishedMs} AND ${routes.id} > ${input.after.id}::uuid))`;
  }
  return tx
    .select(columns)
    .from(routes)
    .leftJoin(tr, and(eq(tr.routeId, routes.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.routeId, routes.id), eq(trd.locale, input.fallback)))
    .leftJoin(media, and(eq(media.tenantId, routes.tenantId), eq(media.id, routes.coverMediaId)))
    .where(and(eq(routes.status, 'published'), cursorCondition))
    .orderBy(sql`${publishedMs} desc`, asc(routes.id))
    .limit(input.limit + 1);
}

export async function findPublishedRoute(tx: Tx, slug: string, locale: Locale, fallback: Locale) {
  const [row] = await tx
    .select(columns)
    .from(routes)
    .leftJoin(tr, and(eq(tr.routeId, routes.id), eq(tr.locale, locale)))
    .leftJoin(trd, and(eq(trd.routeId, routes.id), eq(trd.locale, fallback)))
    .leftJoin(media, and(eq(media.tenantId, routes.tenantId), eq(media.id, routes.coverMediaId)))
    .where(and(eq(routes.slug, slug), eq(routes.status, 'published')));
  return row ?? null;
}

/** Stops in order, each with its place and note. Unpublished places are left out. */
export function routeStopsOf(tx: Tx, routeId: string, locale: Locale, fallback: Locale) {
  const ptr = alias(placeTranslations, 'ptr');
  const ptrd = alias(placeTranslations, 'ptrd');
  const str = alias(routeStopTranslations, 'str');
  const strd = alias(routeStopTranslations, 'strd');
  return tx
    .select({
      position: routeStops.position,
      placeSlug: places.slug,
      placeKind: places.kind,
      location: places.location,
      placeName: ptr.name,
      defaultPlaceName: ptrd.name,
      note: str.note,
      defaultNote: strd.note,
    })
    .from(routeStops)
    .innerJoin(
      places,
      and(eq(places.tenantId, routeStops.tenantId), eq(places.id, routeStops.placeId)),
    )
    .leftJoin(ptr, and(eq(ptr.placeId, places.id), eq(ptr.locale, locale)))
    .leftJoin(ptrd, and(eq(ptrd.placeId, places.id), eq(ptrd.locale, fallback)))
    .leftJoin(str, and(eq(str.stopId, routeStops.id), eq(str.locale, locale)))
    .leftJoin(strd, and(eq(strd.stopId, routeStops.id), eq(strd.locale, fallback)))
    .where(and(eq(routeStops.routeId, routeId), inArray(places.status, ['published'])))
    .orderBy(asc(routeStops.position));
}
