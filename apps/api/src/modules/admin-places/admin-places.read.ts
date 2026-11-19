import type { Tx } from '@andavibe/db';
import {
  type AdminPlace,
  adminPlaceOutputSchema,
  type AdminPlacesQuery,
  adminPlaceSummaryOutputSchema,
  getPublishMissing,
  type Locale,
  type PlaceKind,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { AppError } from '../../lib/errors';
import {
  type AdminListCursor,
  findPlace,
  listPlacesForPanel,
  mediaOf,
  textsOf,
} from './admin-places.repo';

// Reads of the panel: the list and the full place with what it still needs to publish.

const cursorSchema = z.object({ updatedMs: z.number().min(0), id: z.uuid() });

/** The panel list: every status, newest change first. */
export async function listPanelPlaces(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: AdminPlacesQuery,
) {
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listPlacesForPanel(tx, { query, after }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last): AdminListCursor => ({
    updatedMs: last.updatedMs,
    id: last.id,
  }));
  return {
    data: items.map((row) =>
      adminPlaceSummaryOutputSchema.parse({
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        status: row.status,
        name: row.nameEs ?? row.nameEn ?? row.slug,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        updatedAt: row.updatedAt.toISOString(),
      }),
    ),
    page: { nextCursor, limit: query.limit },
  };
}

/** Reads a place with both translations, its photos and what it still needs to publish. */
async function loadPlace(tx: Tx, id: string): Promise<AdminPlace | null> {
  const place = await findPlace(tx, id);
  if (!place) return null;
  // One after another: a transaction runs on a single connection.
  const texts = await textsOf(tx, id);
  const photos = await mediaOf(tx, id);
  const textsIn = (locale: Locale) => {
    const row = texts.find((text) => text.locale === locale);
    return row
      ? {
          name: row.name,
          summary: row.summary,
          whyGo: row.whyGo,
          howToGet: row.howToGet,
          whatToDo: row.whatToDo,
          hoursText: row.hoursText,
          costText: row.costText,
          bestTime: row.bestTime,
          safetyTip: row.safetyTip,
        }
      : null;
  };
  const translations = { es: textsIn('es'), en: textsIn('en') };
  const cover = photos.find((photo) => photo.isCover);
  const location = place.location ? { lat: place.location.lat, lng: place.location.lng } : null;
  return adminPlaceOutputSchema.parse({
    id: place.id,
    slug: place.slug,
    kind: place.kind,
    status: place.status,
    categoryId: place.categoryId,
    zoneId: place.zoneId,
    location,
    address: place.address,
    isIconic: place.isIconic,
    isFree: place.isFree,
    visitMinutes: place.visitMinutes,
    travelMinutes: place.travelMinutes,
    websiteUrl: place.websiteUrl,
    publishedAt: place.publishedAt?.toISOString() ?? null,
    createdAt: place.createdAt.toISOString(),
    updatedAt: place.updatedAt.toISOString(),
    translations,
    media: photos,
    missing: getPublishMissing({
      kind: place.kind as PlaceKind,
      travelMinutes: place.travelMinutes,
      categoryId: place.categoryId,
      location,
      translations,
      cover: cover ? { kind: cover.kind as 'photo' | 'illustration' } : null,
    }),
  });
}

export async function requirePlace(tx: Tx, id: string): Promise<AdminPlace> {
  const place = await loadPlace(tx, id);
  if (!place) throw new AppError('not_found');
  return place;
}

export async function getPanelPlace(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  id: string,
): Promise<AdminPlace> {
  return deps.db.withTenant({ tenantId: tenant.id }, (tx) => requirePlace(tx, id));
}
