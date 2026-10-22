import { type Database, tenants } from '@andavibe/db';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { TenantContext } from '../../lib/context';

/** Only active cities exist for the public API; drafts and paused cities answer 404. */
export async function findActiveTenantBySlug(
  db: Database,
  slug: string,
): Promise<TenantContext | null> {
  const [row] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      defaultLocale: tenants.defaultLocale,
      locales: tenants.locales,
    })
    .from(tenants)
    .where(and(eq(tenants.slug, slug), eq(tenants.status, 'active')));
  return row ?? null;
}

/** Active cities ordered by slug, one row more than the limit to know if there is a next page. */
export function listActiveTenants(db: Database, input: { limit: number; afterSlug?: string }) {
  return db
    .select({
      slug: tenants.slug,
      name: tenants.name,
      defaultLocale: tenants.defaultLocale,
      locales: tenants.locales,
    })
    .from(tenants)
    .where(
      and(
        eq(tenants.status, 'active'),
        input.afterSlug ? gt(tenants.slug, input.afterSlug) : undefined,
      ),
    )
    .orderBy(asc(tenants.slug))
    .limit(input.limit + 1);
}

export async function findCityConfig(db: Database, tenantId: string) {
  const [row] = await db
    .select({
      slug: tenants.slug,
      name: tenants.name,
      defaultLocale: tenants.defaultLocale,
      locales: tenants.locales,
      timezone: tenants.timezone,
      center: tenants.center,
      defaultZoom: tenants.defaultZoom,
      theme: tenants.theme,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  return row ?? null;
}
