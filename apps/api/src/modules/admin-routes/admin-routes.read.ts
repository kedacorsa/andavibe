import type { Tx } from '@andavibe/db';
import {
  type AdminRoute,
  adminRouteOutputSchema,
  type AdminRoutesQuery,
  adminRouteSummaryOutputSchema,
  getRoutePublishMissing,
  type Locale,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { AppError } from '../../lib/errors';
import {
  type AdminListCursor,
  coverOf,
  findRoute,
  listRoutesForPanel,
  routeTextsOf,
  stopsOf,
} from './admin-routes.repo';

// Reads of the panel: the list and the full route with its stops and what it still needs.

const cursorSchema = z.object({ updatedMs: z.number().min(0), id: z.uuid() });

/** The panel list: every status, newest change first. */
export async function listPanelRoutes(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: AdminRoutesQuery,
) {
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listRoutesForPanel(tx, { query, after }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last): AdminListCursor => ({
    updatedMs: last.updatedMs,
    id: last.id,
  }));
  return {
    data: items.map((row) =>
      adminRouteSummaryOutputSchema.parse({
        id: row.id,
        slug: row.slug,
        status: row.status,
        mode: row.mode,
        name: row.nameEs ?? row.nameEn ?? row.slug,
        stopCount: row.stopCount,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        updatedAt: row.updatedAt.toISOString(),
      }),
    ),
    page: { nextCursor, limit: query.limit },
  };
}

async function loadRoute(tx: Tx, id: string): Promise<AdminRoute | null> {
  const route = await findRoute(tx, id);
  if (!route) return null;
  // One after another: a transaction runs on a single connection.
  const texts = await routeTextsOf(tx, id);
  const stopRows = await stopsOf(tx, id);
  const cover = await coverOf(tx, route.coverMediaId);
  const textsIn = (locale: Locale) => {
    const row = texts.find((text) => text.locale === locale);
    return row ? { name: row.name, summary: row.summary, description: row.description } : null;
  };
  const translations = { es: textsIn('es'), en: textsIn('en') };
  const stops = stopRows.map((row) => {
    const noteIn = (locale: Locale) =>
      row.notes.find((note) => note.locale === locale)?.note ?? null;
    return {
      id: row.id,
      position: row.position,
      note: { es: noteIn('es'), en: noteIn('en') },
      place: {
        id: row.placeId,
        slug: row.slug,
        kind: row.kind,
        status: row.status,
        name: row.nameEs ?? row.slug,
        location: row.location ? { lat: row.location.lat, lng: row.location.lng } : null,
      },
    };
  });
  return adminRouteOutputSchema.parse({
    id: route.id,
    slug: route.slug,
    status: route.status,
    mode: route.mode,
    durationMinutes: route.durationMinutes,
    distanceKm: route.distanceKm === null ? null : Number(route.distanceKm),
    cover,
    publishedAt: route.publishedAt?.toISOString() ?? null,
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
    translations,
    stops,
    missing: getRoutePublishMissing({
      translations,
      stops: stops.map((stop) => ({
        published: stop.place.status === 'published',
        note: stop.note,
      })),
    }),
  });
}

export async function requireRoute(tx: Tx, id: string): Promise<AdminRoute> {
  const route = await loadRoute(tx, id);
  if (!route) throw new AppError('not_found');
  return route;
}

export async function getPanelRoute(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  id: string,
): Promise<AdminRoute> {
  return deps.db.withTenant({ tenantId: tenant.id }, (tx) => requireRoute(tx, id));
}
