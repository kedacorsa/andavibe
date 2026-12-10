import type { Tx } from '@andavibe/db';
import {
  type AdminZone,
  adminZoneOutputSchema,
  type CreateZoneInput,
  LOCALES,
  type UpdateZoneInput,
  cacheTag,
} from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit } from '../../lib/audit';
import type { TenantContext } from '../../lib/context';
import { AppError } from '../../lib/errors';
import { uniqueViolationOf } from '../../lib/pg-errors';
import {
  findZone,
  insertZone,
  listAllZones,
  updateZoneRow,
  upsertZoneName,
} from './admin-zones.repo';

type ZoneRow = NonNullable<Awaited<ReturnType<typeof findZone>>>;

function toZone(row: ZoneRow): AdminZone {
  return adminZoneOutputSchema.parse({
    id: row.id,
    slug: row.slug,
    position: row.position,
    names: { es: row.nameEs, en: row.nameEn },
  });
}

async function requireZone(tx: Tx, id: string): Promise<AdminZone> {
  const row = await findZone(tx, id);
  if (!row) throw new AppError('not_found');
  return toZone(row);
}

/** A slug taken in the city answers 409; anything else goes up as it is. */
function slugConflict(error: unknown): unknown {
  return uniqueViolationOf(error)?.constraint === 'zones_tenant_slug_unique'
    ? new AppError('conflict', 'El slug ya existe')
    : error;
}

/** GET /v1/{city}/admin/zones */
export async function listPanelZones(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
): Promise<AdminZone[]> {
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) => listAllZones(tx));
  return rows.map(toZone);
}

/** POST /v1/{city}/admin/zones, with its name in both languages. */
export async function createPanelZone(
  deps: Pick<AppDeps, 'db' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: CreateZoneInput,
): Promise<AdminZone> {
  const zone = await deps.db
    .withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
      const zoneId = await insertZone(tx, {
        tenantId: tenant.id,
        slug: input.slug,
        position: input.position,
      });
      for (const locale of LOCALES) {
        await upsertZoneName(tx, { tenantId: tenant.id, zoneId, locale }, input.names[locale]);
      }
      await recordAudit(tx, tenant.id, actor, {
        action: 'zone.create',
        entityType: 'zone',
        entityId: zoneId,
        changes: input,
      });
      return requireZone(tx, zoneId);
    })
    .catch((error: unknown) => {
      throw slugConflict(error);
    });
  // Zone names show on cards and place pages of the web (D-071).
  await deps.webCache.revalidate([cacheTag(tenant.slug, 'catalogs')]);
  return zone;
}

/** PATCH /v1/{city}/admin/zones/{id} */
export async function updatePanelZone(
  deps: Pick<AppDeps, 'db' | 'webCache'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: UpdateZoneInput,
): Promise<AdminZone> {
  const zone = await deps.db
    .withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
      await requireZone(tx, id);
      const { names, ...columns } = input;
      await updateZoneRow(tx, id, columns);
      for (const locale of LOCALES) {
        const name = names?.[locale];
        if (name) await upsertZoneName(tx, { tenantId: tenant.id, zoneId: id, locale }, name);
      }
      await recordAudit(tx, tenant.id, actor, {
        action: 'zone.update',
        entityType: 'zone',
        entityId: id,
        changes: input,
      });
      return requireZone(tx, id);
    })
    .catch((error: unknown) => {
      throw slugConflict(error);
    });
  // Zone names show on cards and place pages of the web (D-071).
  await deps.webCache.revalidate([cacheTag(tenant.slug, 'catalogs')]);
  return zone;
}
