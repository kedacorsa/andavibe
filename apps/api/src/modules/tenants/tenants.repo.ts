import { type Database, tenants } from '@andavibe/db';
import { and, eq } from 'drizzle-orm';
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
