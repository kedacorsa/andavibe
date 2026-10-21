import type { AppDeps } from '../../app';
import { cached, cacheKey } from '../../lib/cache';
import type { TenantContext } from '../../lib/context';
import { findActiveTenantBySlug } from './tenants.repo';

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
