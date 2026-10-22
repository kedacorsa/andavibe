import {
  placeDetailOutputSchema,
  type PlacesQuery,
  placeSummaryOutputSchema,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, invalidCursor, paginate } from '../../lib/cursor';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { toMediaOutput } from '../../lib/media';
import {
  findPublishedPlace,
  listPublishedPlaces,
  type PlaceListCursor,
  placeMediaList,
  placeTexts,
  routesWithPlace,
} from './places.repo';

const cursorSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('near'), distance: z.number().min(0), id: z.uuid() }),
  z.object({
    mode: z.literal('default'),
    iconic: z.boolean(),
    publishedMs: z.number().int().min(0),
    id: z.uuid(),
  }),
]);

export async function listPlaces(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: PlacesQuery,
) {
  const { locale, fallback } = resolveLocale(query.locale, tenant);
  const after = decodeCursor(query.cursor, cursorSchema);
  // A cursor from the other ordering does not belong to this query.
  if (after && (after.mode === 'near') !== Boolean(query.near)) throw invalidCursor();
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listPublishedPlaces(tx, { query, locale, fallback, after }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last): PlaceListCursor =>
    query.near
      ? { mode: 'near', distance: last.distance ?? 0, id: last.id }
      : { mode: 'default', iconic: last.isIconic, publishedMs: last.publishedMs, id: last.id },
  );

  return {
    data: items.map((row) => {
      const name = pickTranslation(row.name, row.defaultName);
      const summary = name.fallback ? row.defaultSummary : row.summary;
      return placeSummaryOutputSchema.parse({
        slug: row.slug,
        kind: row.kind,
        name: name.value ?? row.slug,
        summary,
        category: row.category,
        zone: row.zone,
        location: { lat: row.location.lat, lng: row.location.lng },
        isIconic: row.isIconic,
        isFree: row.isFree,
        cover: toMediaOutput(row, locale),
        ...(query.near && row.distance !== null
          ? { distanceMeters: Math.round(row.distance) }
          : {}),
        fallback: name.fallback,
      });
    }),
    page: { nextCursor, limit: query.limit },
  };
}

/** The full public page of a place, with its photos and the routes that include it. */
export async function getPlace(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  slug: string,
  requestedLocale: PlacesQuery['locale'],
) {
  const { locale, fallback } = resolveLocale(requestedLocale, tenant);
  return deps.db.withTenant({ tenantId: tenant.id }, async (tx) => {
    const place = await findPublishedPlace(tx, slug);
    if (!place) return null;
    const [texts, mediaRows, routeRows] = await Promise.all([
      placeTexts(tx, place.id, [locale, fallback]),
      placeMediaList(tx, place.id),
      routesWithPlace(tx, place.id, locale, fallback),
    ]);
    const text = pickTranslation(
      texts.find((row) => row.locale === locale) ?? null,
      texts.find((row) => row.locale === fallback) ?? null,
    );
    return {
      data: placeDetailOutputSchema.parse({
        slug: place.slug,
        kind: place.kind,
        name: text.value?.name ?? place.slug,
        summary: text.value?.summary ?? null,
        whyGo: text.value?.whyGo ?? null,
        howToGet: text.value?.howToGet ?? null,
        whatToDo: text.value?.whatToDo ?? null,
        hoursText: text.value?.hoursText ?? null,
        costText: text.value?.costText ?? null,
        bestTime: text.value?.bestTime ?? null,
        safetyTip: text.value?.safetyTip ?? null,
        category: place.category,
        zone: place.zone,
        location: { lat: place.location.lat, lng: place.location.lng },
        address: place.address,
        isIconic: place.isIconic,
        isFree: place.isFree,
        visitMinutes: place.visitMinutes,
        travelMinutes: place.travelMinutes,
        websiteUrl: place.websiteUrl,
        media: mediaRows.map((row) => ({ ...toMediaOutput(row, locale), isCover: row.isCover })),
        routes: routeRows.map((row) => ({
          slug: row.slug,
          name: pickTranslation(row.name, row.defaultName).value ?? row.slug,
        })),
        fallback: text.fallback,
      }),
    };
  });
}
