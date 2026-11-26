import { type AuditEntry, auditEntryOutputSchema, type AuditQuery } from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { type AuditCursor, listCityAudit, listPlatformAudit } from './audit.repo';

const cursorSchema = z.object({ createdMs: z.number().min(0), id: z.uuid() });

type AuditRow = Awaited<ReturnType<typeof listCityAudit>>[number];

function toEntry(row: AuditRow): AuditEntry {
  return auditEntryOutputSchema.parse({
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    changes: row.changes,
    // A deleted user leaves the entry without its author (docs/02-modelo-de-datos.md).
    actor:
      row.actorId === null
        ? null
        : { id: row.actorId, name: row.actorName ?? '', email: row.actorEmail ?? '' },
    createdAt: row.createdAt.toISOString(),
  });
}

function page(rows: AuditRow[], limit: number) {
  const { items, nextCursor } = paginate(rows, limit, (last): AuditCursor => ({
    createdMs: last.createdMs,
    id: last.id,
  }));
  return { data: items.map(toEntry), page: { nextCursor, limit } };
}

/** GET /v1/{city}/admin/audit */
export async function listCityAuditLog(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: AuditQuery,
) {
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listCityAudit(tx, { entityType: query.entityType, after, limit: query.limit }),
  );
  return page(rows, query.limit);
}

/** GET /v1/admin/audit: the global log, without a screen in the pilot (D-055). */
export async function listPlatformAuditLog(deps: Pick<AppDeps, 'db'>, query: AuditQuery) {
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await listPlatformAudit(deps.db.db, {
    entityType: query.entityType,
    after,
    limit: query.limit,
  });
  return page(rows, query.limit);
}
