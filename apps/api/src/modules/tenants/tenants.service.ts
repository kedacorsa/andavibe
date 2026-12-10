import {
  type CitySettings,
  cityConfigOutputSchema,
  type CreateTenantInput,
  type Pagination,
  type PlatformTenant,
  platformTenantOutputSchema,
  settingsOutputSchema,
  slugSchema,
  tenantSummaryOutputSchema,
  type UpdateSettingsInput,
  type UpdateTenantInput,
  cacheTag,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit, recordPlatformAudit } from '../../lib/audit';
import { cached, cacheKey } from '../../lib/cache';
import { bumpCitiesVersion } from '../../lib/content-version';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { AppError } from '../../lib/errors';
import {
  CHECK_VIOLATION,
  invalidParameterOf,
  NO_DATA_FOUND,
  pgCodeOf,
  uniqueViolationOf,
} from '../../lib/pg-errors';
import {
  callCreateTenant,
  callUpdateTenant,
  callUpdateTenantSettings,
  findActiveTenantBySlug,
  findCityConfig,
  findPlatformTenant,
  findSettings,
  findTenantBySlug,
  listActiveTenants,
  listAllTenants,
  listCitySlugs,
} from './tenants.repo';

/** Slug to tenant lives 5 minutes in Redis (docs/08-escalabilidad.md). */
export const TENANT_CACHE_SECONDS = 5 * 60;

export function tenantCacheKey(slug: string): string {
  return cacheKey(slug, 'tenant');
}

/** The panel also opens cities in draft or paused (D-050); the public API, only active ones. */
export function panelTenantCacheKey(slug: string): string {
  return cacheKey(slug, 'panel-tenant');
}

export async function resolveTenant(
  deps: Pick<AppDeps, 'db' | 'redis'>,
  slug: string,
  scope: 'public' | 'panel' = 'public',
): Promise<TenantContext | null> {
  const { value } =
    scope === 'public'
      ? await cached(deps.redis, tenantCacheKey(slug), TENANT_CACHE_SECONDS, () =>
          findActiveTenantBySlug(deps.db.db, slug),
        )
      : await cached(deps.redis, panelTenantCacheKey(slug), TENANT_CACHE_SECONDS, () =>
          findTenantBySlug(deps.db.db, slug),
        );
  return value;
}

/**
 * After a city changes, its cached slug entries, public configuration and web pages go, so
 * the change shows at once. The public list of cities follows within its catalog TTL.
 */
async function forgetTenant(
  deps: Pick<AppDeps, 'redis' | 'webCache'>,
  slug: string,
): Promise<void> {
  await deps.redis.del([tenantCacheKey(slug), panelTenantCacheKey(slug), cacheKey(slug, 'config')]);
  // Every page of the web reads its city: name, theme and status (D-071).
  await deps.webCache.revalidate([cacheTag(slug, 'city')]);
}

/**
 * Turns an error of the tenant write functions into the API answer: a bad input is 400 on
 * its field, a taken slug 409, a city that does not exist 404 (D-050).
 */
function tenantWriteError(error: unknown): unknown {
  const invalid = invalidParameterOf(error);
  if (invalid) {
    return new AppError('validation_failed', undefined, [
      { path: `body.${invalid.field}`, code: invalid.reason },
    ]);
  }
  if (uniqueViolationOf(error)) return new AppError('conflict', 'El slug ya existe');
  // The only CHECK the settings can break: the default locale must be one of the locales.
  if (pgCodeOf(error) === CHECK_VIOLATION) {
    return new AppError('validation_failed', undefined, [
      { path: 'body.defaultLocale', code: 'not_in_locales' },
    ]);
  }
  if (pgCodeOf(error) === NO_DATA_FOUND) return new AppError('not_found');
  return error;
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

type SettingsRow = NonNullable<Awaited<ReturnType<typeof findSettings>>>;

function toSettings(row: SettingsRow): CitySettings {
  return settingsOutputSchema.parse({
    ...row,
    center: { lat: row.center.lat, lng: row.center.lng },
  });
}

/** GET /v1/{city}/admin/settings, also for a city in draft. */
export async function getSettings(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
): Promise<CitySettings> {
  const row = await findSettings(deps.db.db, tenant.id);
  if (!row) throw new AppError('not_found');
  return toSettings(row);
}

/** PATCH /v1/{city}/admin/settings, through update_tenant_settings, in the city audit log. */
export async function updateSettings(
  deps: Pick<AppDeps, 'db' | 'redis' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: UpdateSettingsInput,
): Promise<CitySettings> {
  const row = await deps.db
    .withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
      await callUpdateTenantSettings(tx, tenant.id, input);
      await recordAudit(tx, tenant.id, actor, {
        action: 'settings.update',
        entityType: 'tenant',
        entityId: tenant.id,
        changes: input,
      });
      return findSettings(tx, tenant.id);
    })
    .catch((error: unknown) => {
      throw tenantWriteError(error);
    });
  await forgetTenant(deps, tenant.slug);
  if (!row) throw new AppError('not_found');
  return toSettings(row);
}

type PlatformRow = NonNullable<Awaited<ReturnType<typeof findPlatformTenant>>>;

function toPlatformTenant(row: PlatformRow): PlatformTenant {
  return platformTenantOutputSchema.parse({ ...row, createdAt: row.createdAt.toISOString() });
}

/** GET /v1/admin/tenants: every city, in any status. */
export async function listPlatformTenants(deps: Pick<AppDeps, 'db'>, query: Pagination) {
  const after = decodeCursor(query.cursor, tenantsCursorSchema);
  const rows = await listAllTenants(deps.db.db, { limit: query.limit, afterSlug: after?.[0] });
  const { items, nextCursor } = paginate(rows, query.limit, (last) => [last.slug]);
  return { data: items.map(toPlatformTenant), page: { nextCursor, limit: query.limit } };
}

/**
 * POST /v1/admin/tenants: a new city in draft and empty, in the global audit log. A slug
 * used before by a city removed in local work may still be cached: it goes too.
 */
export async function createPlatformTenant(
  deps: Pick<AppDeps, 'db' | 'redis' | 'webCache'>,
  actor: AuditActor,
  input: CreateTenantInput,
): Promise<PlatformTenant> {
  const created = await deps.db.db
    .transaction(async (tx) => {
      const id = await callCreateTenant(tx, input);
      await recordPlatformAudit(tx, actor, {
        action: 'tenant.create',
        entityType: 'tenant',
        entityId: id,
        changes: input,
      });
      const row = await findPlatformTenant(tx, id);
      if (!row) throw new Error('City was not created');
      return toPlatformTenant(row);
    })
    .catch((error: unknown) => {
      throw tenantWriteError(error);
    });
  await forgetTenant(deps, created.slug);
  return created;
}

/** PATCH /v1/admin/tenants/{id}: name, timezone or status. */
export async function updatePlatformTenant(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger' | 'webCache'>,
  actor: AuditActor,
  id: string,
  input: UpdateTenantInput,
): Promise<PlatformTenant> {
  const row = await deps.db.db
    .transaction(async (tx) => {
      await callUpdateTenant(tx, id, input);
      await recordPlatformAudit(tx, actor, {
        action: 'tenant.update',
        entityType: 'tenant',
        entityId: id,
        changes: input,
      });
      return findPlatformTenant(tx, id);
    })
    .catch((error: unknown) => {
      throw tenantWriteError(error);
    });
  if (!row) throw new AppError('not_found');
  await forgetTenant(deps, row.slug);
  // Its name or status may change what the public list of cities shows (D-063).
  await bumpCitiesVersion(deps);
  return toPlatformTenant(row);
}

/** The slugs of every city, for changes that reach all of them, such as a category. */
export async function allCitySlugs(deps: Pick<AppDeps, 'db'>): Promise<string[]> {
  return listCitySlugs(deps.db.db);
}
