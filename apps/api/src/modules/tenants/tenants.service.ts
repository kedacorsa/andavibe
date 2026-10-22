import {
  cityConfigOutputSchema,
  type Pagination,
  slugSchema,
  tenantSummaryOutputSchema,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { cached, cacheKey } from '../../lib/cache';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { findActiveTenantBySlug, findCityConfig, listActiveTenants } from './tenants.repo';

/** Slug to tenant lives 5 minutes in Redis (docs/08-escalabilidad.md). */
export const TENANT_CACHE_SECONDS = 5 * 60;

export function tenantCacheKey(slug: string): string {
  return cacheKey(slug, 'tenant');
}

export async function resolveTenant(
  deps: Pick<AppDeps, 'db' | 'redis'>,
  slug: string,
): Promise<TenantContext | null> {
  const { value } = await cached(deps.redis, tenantCacheKey(slug), TENANT_CACHE_SECONDS, () =>
    findActiveTenantBySlug(deps.db.db, slug),
  );
  return value;
}

const tenantsCursorSchema = z.tuple([slugSchema]);

export async function listTenants(deps: Pick<AppDeps, 'db'>, query: Pagination) {
  const after = decodeCursor(query.cursor, tenantsCursorSchema);
  const rows = await listActiveTenants(deps.db.db, { limit: query.limit, afterSlug: after?.[0] });
  const { items, nextCursor } = paginate(rows, query.limit, (last) => [last.slug]);
  return {
    data: items.map((row) => tenantSummaryOutputSchema.parse(row)),
    page: { nextCursor, limit: query.limit },
  };
}

export async function getCityConfig(deps: Pick<AppDeps, 'db'>, tenant: TenantContext) {
  const row = await findCityConfig(deps.db.db, tenant.id);
  return row ? { data: cityConfigOutputSchema.parse(row) } : null;
}
