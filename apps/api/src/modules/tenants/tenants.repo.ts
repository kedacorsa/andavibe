import { type Database, tenants, type Tx } from '@andavibe/db';
import type { CreateTenantInput, Locale, UpdateSettingsInput } from '@andavibe/shared';
import { and, asc, eq, gt, type SQL, sql } from 'drizzle-orm';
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
      timezone: tenants.timezone,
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

/** The panel works on a city in any status: a new city starts in draft (D-050). */
export async function findTenantBySlug(db: Database, slug: string): Promise<TenantContext | null> {
  const [row] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      defaultLocale: tenants.defaultLocale,
      locales: tenants.locales,
      timezone: tenants.timezone,
    })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  return row ?? null;
}

export async function findSettings(db: Database | Tx, tenantId: string) {
  const [row] = await db
    .select({
      slug: tenants.slug,
      name: tenants.name,
      status: tenants.status,
      timezone: tenants.timezone,
      theme: tenants.theme,
      center: tenants.center,
      defaultZoom: tenants.defaultZoom,
      locales: tenants.locales,
      defaultLocale: tenants.defaultLocale,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId));
  return row ?? null;
}

const platformColumns = {
  id: tenants.id,
  slug: tenants.slug,
  name: tenants.name,
  status: tenants.status,
  timezone: tenants.timezone,
  locales: tenants.locales,
  defaultLocale: tenants.defaultLocale,
  createdAt: tenants.createdAt,
};

/** Every city, in any status, ordered by slug. */
export function listAllTenants(db: Database, input: { limit: number; afterSlug?: string }) {
  return db
    .select(platformColumns)
    .from(tenants)
    .where(input.afterSlug ? gt(tenants.slug, input.afterSlug) : undefined)
    .orderBy(asc(tenants.slug))
    .limit(input.limit + 1);
}

export async function findPlatformTenant(db: Database | Tx, id: string) {
  const [row] = await db.select(platformColumns).from(tenants).where(eq(tenants.id, id));
  return row ?? null;
}

// The API writes tenants only through these functions (migration 0009, D-050).

export async function callCreateTenant(tx: Tx, input: CreateTenantInput): Promise<string> {
  const result = await tx.execute<{ id: string }>(sql`
    SELECT create_tenant(${input.slug}, ${input.name}, ${input.timezone}, ${input.defaultLocale},
      ${textArray(input.locales)}, ${input.center.lng}, ${input.center.lat},
      ${input.defaultZoom}::smallint, ${JSON.stringify(input.theme)}::jsonb) AS id`);
  const id = result.rows[0]?.id;
  if (!id) throw new Error('City was not created');
  return id;
}

export async function callUpdateTenant(
  tx: Tx,
  id: string,
  input: { name?: string; status?: string; timezone?: string },
): Promise<void> {
  await tx.execute(sql`
    SELECT update_tenant(${id}::uuid, ${input.name ?? null}, ${input.status ?? null},
      ${input.timezone ?? null})`);
}

export async function callUpdateTenantSettings(
  tx: Tx,
  id: string,
  input: UpdateSettingsInput,
): Promise<void> {
  const locales = input.locales ? textArray(input.locales) : sql`NULL::text[]`;
  await tx.execute(sql`
    SELECT update_tenant_settings(${id}::uuid,
      ${input.theme ? JSON.stringify(input.theme) : null}::jsonb,
      ${input.center?.lng ?? null}::double precision, ${input.center?.lat ?? null}::double precision,
      ${input.defaultZoom ?? null}::smallint, ${locales}, ${input.defaultLocale ?? null})`);
}

/** A text[] built from parameters, one per locale. */
function textArray(values: readonly Locale[]): SQL {
  return sql`ARRAY[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;
}

export async function listCitySlugs(db: Database): Promise<string[]> {
  const rows = await db.select({ slug: tenants.slug }).from(tenants);
  return rows.map((row) => row.slug);
}
