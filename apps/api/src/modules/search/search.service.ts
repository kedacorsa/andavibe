import { type SearchQuery, type SearchResult, searchResultOutputSchema } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { toMediaOutput } from '../../lib/media';
import { searchPlaces, searchRoutes, useSearchThreshold } from './search.repo';

/** Places and routes by name, the closest first (D-067). Events join in sprint 6. */
export async function search(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: SearchQuery,
): Promise<SearchResult[]> {
  const { locale, fallback } = resolveLocale(query.locale, tenant);
  const input = { term: query.q, locale, fallback, limit: query.limit };
  const [placeRows, routeRows] = await deps.db.withTenant({ tenantId: tenant.id }, async (tx) => {
    await useSearchThreshold(tx);
    return Promise.all([searchPlaces(tx, input), searchRoutes(tx, input)]);
  });

  const scored = [
    ...placeRows.map((row) => ({ score: row.score, row, type: 'place' as const, kind: row.kind })),
    ...routeRows.map((row) => ({ score: row.score, row, type: 'route' as const, kind: null })),
  ].sort((a, b) => b.score - a.score || a.row.slug.localeCompare(b.row.slug));

  return scored.slice(0, query.limit).map(({ row, type, kind }) => {
    const name = pickTranslation(row.name, row.defaultName);
    return searchResultOutputSchema.parse({
      type,
      slug: row.slug,
      kind,
      name: name.value ?? row.slug,
      summary: name.fallback ? row.defaultSummary : row.summary,
      cover: toMediaOutput(row, locale),
      fallback: name.fallback,
    });
  });
}
