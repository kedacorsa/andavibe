import { adminAuditLog, auditLog, type Database, type Tx, users } from '@andavibe/db';
import { and, desc, eq, sql } from 'drizzle-orm';

export interface AuditCursor {
  createdMs: number;
  id: string;
}

const cityCreatedMs = sql<number>`floor(extract(epoch from ${auditLog.createdAt}) * 1000)::float8`;
const platformCreatedMs = sql<number>`floor(extract(epoch from ${adminAuditLog.createdAt}) * 1000)::float8`;

/** The city audit log, newest first, with its author. Runs inside withTenant. */
export function listCityAudit(
  tx: Tx,
  input: { entityType?: string; after?: AuditCursor; limit: number },
) {
  return tx
    .select({
      id: auditLog.id,
      action: auditLog.action,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      changes: auditLog.changes,
      createdAt: auditLog.createdAt,
      createdMs: cityCreatedMs,
      actorId: users.id,
      actorName: users.name,
      actorEmail: users.email,
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .where(
      and(
        input.entityType ? eq(auditLog.entityType, input.entityType) : undefined,
        input.after
          ? sql`(${cityCreatedMs}, ${auditLog.id}) < (${input.after.createdMs}, ${input.after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(cityCreatedMs), desc(auditLog.id))
    .limit(input.limit + 1);
}

/** The global audit log of the superadmin and the database scripts, newest first. */
export function listPlatformAudit(
  db: Database,
  input: { entityType?: string; after?: AuditCursor; limit: number },
) {
  return db
    .select({
      id: adminAuditLog.id,
      action: adminAuditLog.action,
      entityType: adminAuditLog.entityType,
      entityId: adminAuditLog.entityId,
      changes: adminAuditLog.changes,
      createdAt: adminAuditLog.createdAt,
      createdMs: platformCreatedMs,
      actorId: users.id,
      actorName: users.name,
      actorEmail: users.email,
    })
    .from(adminAuditLog)
    .leftJoin(users, eq(users.id, adminAuditLog.actorId))
    .where(
      and(
        input.entityType ? eq(adminAuditLog.entityType, input.entityType) : undefined,
        input.after
          ? sql`(${platformCreatedMs}, ${adminAuditLog.id}) < (${input.after.createdMs}, ${input.after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(platformCreatedMs), desc(adminAuditLog.id))
    .limit(input.limit + 1);
}
