import {
  type listQuerySchema,
  type Locale,
  routeDetailOutputSchema,
  routeSummaryOutputSchema,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { type MediaRow, toMediaOutput } from '../../lib/media';
import { findPublishedRoute, listPublishedRoutes, routeStopsOf } from './routes.repo';

const cursorSchema = z.object({ publishedMs: z.number().int().min(0), id: z.uuid() });

interface RouteRow extends MediaRow {
  slug: string;
  mode: string;
  durationMinutes: number | null;
  distanceKm: string | null;
  stopCount: number;
  name: string | null;
  summary: string | null;
  defaultName: string | null;
  defaultSummary: string | null;
}

function toSummary(row: RouteRow, locale: Locale) {
  const name = pickTranslation(row.name, row.defaultName);
  return {
    slug: row.slug,
    mode: row.mode,
    name: name.value ?? row.slug,
    summary: name.fallback ? row.defaultSummary : row.summary,
    durationMinutes: row.durationMinutes,
    distanceKm: row.distanceKm === null ? null : Number(row.distanceKm),
    stopCount: row.stopCount,
    cover: toMediaOutput(row, locale),
    fallback: name.fallback,
  };
}

export async function listRoutes(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: z.output<typeof listQuerySchema>,
) {
  const { locale, fallback } = resolveLocale(query.locale, tenant);
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listPublishedRoutes(tx, { locale, fallback, after, limit: query.limit }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    publishedMs: last.publishedMs,
    id: last.id,
  }));
  return {
    data: items.map((row) => routeSummaryOutputSchema.parse(toSummary(row, locale))),
    page: { nextCursor, limit: query.limit },
  };
}

/** A route with its stops in order (docs/03-api.md). */
export async function getRoute(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  slug: string,
  requestedLocale: Locale | undefined,
) {
  const { locale, fallback } = resolveLocale(requestedLocale, tenant);
  return deps.db.withTenant({ tenantId: tenant.id }, async (tx) => {
    const route = await findPublishedRoute(tx, slug, locale, fallback);
    if (!route) return null;
    const stops = await routeStopsOf(tx, route.id, locale, fallback);
    const summary = toSummary(route, locale);
    return {
      data: routeDetailOutputSchema.parse({
        ...summary,
        description: summary.fallback ? route.defaultDescription : route.description,
        stops: stops.map((stop) => ({
          position: stop.position,
          place: {
            slug: stop.placeSlug,
            kind: stop.placeKind,
            name: pickTranslation(stop.placeName, stop.defaultPlaceName).value ?? stop.placeSlug,
            location: { lat: stop.location.lat, lng: stop.location.lng },
          },
          note: pickTranslation(stop.note, stop.defaultNote).value,
        })),
      }),
    };
  });
}
