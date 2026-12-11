import {
  type FavoriteParams,
  type FavoriteType,
  type listQuerySchema,
  type SavedItem,
  savedItemOutputSchema,
  type VisitedItem,
  visitedItemOutputSchema,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { AppError } from '../../lib/errors';
import { countInteraction } from '../../lib/interactions';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { type MediaRow, toMediaOutput } from '../../lib/media';
import {
  addFavorite,
  addVisit,
  isFavorite,
  isPublished,
  isVisited,
  listFavoritePlaces,
  listFavoriteRoutes,
  listVisitedPlaces,
  removeFavorite,
  removeVisit,
} from './saved.repo';

type ListQuery = z.output<typeof listQuerySchema>;
const cursorSchema = z.object({ ms: z.number(), id: z.uuid() });

interface Who {
  tenant: TenantContext;
  userId: string;
}

const scope = ({ tenant, userId }: Who) => ({ tenantId: tenant.id, userId });

interface TargetRow extends MediaRow {
  rowId: string;
  at: Date;
  ms: number;
  id: string;
  slug: string;
  name: string | null;
  summary: string | null;
  defaultName: string | null;
  defaultSummary: string | null;
}

function target(row: TargetRow, locale: Parameters<typeof toMediaOutput>[1]) {
  const name = pickTranslation(row.name, row.defaultName);
  return {
    id: row.id,
    slug: row.slug,
    name: name.value ?? row.slug,
    summary: name.fallback ? row.defaultSummary : row.summary,
    cover: toMediaOutput(row, locale),
  };
}

/** Newer first; the row id breaks ties, as in the queries. */
function newerFirst(a: { ms: number; rowId: string }, b: { ms: number; rowId: string }): number {
  return b.ms - a.ms || (a.rowId < b.rowId ? 1 : a.rowId > b.rowId ? -1 : 0);
}

/** GET /v1/{city}/me/favorites: places and routes in one list, the latest saved first. */
export async function listFavorites(deps: Pick<AppDeps, 'db'>, who: Who, query: ListQuery) {
  const { locale, fallback } = resolveLocale(query.locale, who.tenant);
  const after = decodeCursor(query.cursor, cursorSchema);
  const input = { locale, fallback, after, limit: query.limit };
  // Each list brings one page; merged, the first `limit` are this page.
  const [placeRows, routeRows] = await deps.db.withTenant(scope(who), (tx) =>
    Promise.all([listFavoritePlaces(tx, input), listFavoriteRoutes(tx, input)]),
  );
  const rows = [
    ...placeRows.map((row) => ({ ...row, type: 'place' as const })),
    ...routeRows.map((row) => ({ ...row, kind: null, type: 'route' as const })),
  ].sort(newerFirst);
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    ms: last.ms,
    id: last.rowId,
  }));
  const data: SavedItem[] = items.map((row) =>
    savedItemOutputSchema.parse({
      type: row.type,
      kind: row.kind,
      ...target(row, locale),
      savedAt: row.at.toISOString(),
    }),
  );
  return { data, page: { nextCursor, limit: query.limit } };
}

/** GET /v1/{city}/me/visits */
export async function listVisits(deps: Pick<AppDeps, 'db'>, who: Who, query: ListQuery) {
  const { locale, fallback } = resolveLocale(query.locale, who.tenant);
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant(scope(who), (tx) =>
    listVisitedPlaces(tx, { locale, fallback, after, limit: query.limit }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    ms: last.ms,
    id: last.rowId,
  }));
  const data: VisitedItem[] = items.map((row) =>
    visitedItemOutputSchema.parse({
      kind: row.kind,
      ...target(row, locale),
      visitedAt: row.at.toISOString(),
    }),
  );
  return { data, page: { nextCursor, limit: query.limit } };
}

export async function favoriteState(deps: Pick<AppDeps, 'db'>, who: Who, params: FavoriteParams) {
  const saved = await deps.db.withTenant(scope(who), (tx) =>
    isFavorite(tx, params.type, params.id),
  );
  return { saved };
}

/**
 * PUT: saves a published place or route; 404 otherwise. Repeating it changes nothing. The
 * first save adds an anonymous `save` interaction, once the row is written (D-082).
 */
export async function saveFavorite(
  deps: Pick<AppDeps, 'db' | 'redis'>,
  who: Who,
  params: { type: FavoriteType; id: string },
): Promise<void> {
  const added = await deps.db.withTenant(scope(who), async (tx) => {
    if (!(await isPublished(tx, params.type, params.id))) throw new AppError('not_found');
    return addFavorite(tx, { ...scope(who), type: params.type, id: params.id });
  });
  if (added) {
    await countInteraction(deps.redis, who.tenant, {
      targetType: params.type,
      targetId: params.id,
      kind: 'save',
    });
  }
}

export async function unsaveFavorite(deps: Pick<AppDeps, 'db'>, who: Who, params: FavoriteParams) {
  await deps.db.withTenant(scope(who), (tx) => removeFavorite(tx, params.type, params.id));
}

export async function visitState(deps: Pick<AppDeps, 'db'>, who: Who, placeId: string) {
  const visited = await deps.db.withTenant(scope(who), (tx) => isVisited(tx, placeId));
  return { visited };
}

/** PUT: marks a published place as visited; 404 otherwise. Repeating it changes nothing. */
export async function markVisited(deps: Pick<AppDeps, 'db'>, who: Who, placeId: string) {
  await deps.db.withTenant(scope(who), async (tx) => {
    if (!(await isPublished(tx, 'place', placeId))) throw new AppError('not_found');
    await addVisit(tx, { ...scope(who), placeId });
  });
}

export async function unmarkVisited(deps: Pick<AppDeps, 'db'>, who: Who, placeId: string) {
  await deps.db.withTenant(scope(who), (tx) => removeVisit(tx, placeId));
}
