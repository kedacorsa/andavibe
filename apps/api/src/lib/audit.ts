import { adminAuditLog, auditLog, type Database, type Tx } from '@andavibe/db';
import type { Request, Response } from 'express';
import { AppError } from './errors';

/**
 * One write of the panel: what was done, to what, and the fields it changed. Actions are
 * `{entity}.{verb}`, for example `place.create` or `place.publish` (docs/03-api.md).
 */
export interface AuditEntry {
  action: string;
  entityType: string;
  entityId: string | null;
  changes?: Record<string, unknown> | null;
}

/** Who did it and from where. The actor always comes from the session (rule 4 of 05-permisos.md). */
export interface AuditActor {
  userId: string;
  ip: string | null;
}

/** The actor of a panel request. Only call it behind requireSession. */
export function auditActorOf(req: Request, res: Response): AuditActor {
  const session = res.locals.session;
  if (!session) throw new AppError('unauthenticated');
  return { userId: session.user.id, ip: req.ip ?? null };
}

/**
 * Writes the city audit log inside the transaction of the change itself, so a change
 * without its log entry, or a log entry without its change, can never be saved (control
 * "bitácora", rule 5 of 05-permisos.md). The city comes from the transaction's RLS scope.
 */
export async function recordAudit(
  tx: Tx,
  tenantId: string,
  actor: AuditActor,
  entry: AuditEntry,
): Promise<void> {
  await tx.insert(auditLog).values({
    tenantId,
    actorId: actor.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    changes: entry.changes ?? null,
    ip: actor.ip,
  });
}

/** The same for superadmin actions outside a city, in the global audit log. */
export async function recordPlatformAudit(
  db: Database | Tx,
  actor: AuditActor,
  entry: AuditEntry,
): Promise<void> {
  await db.insert(adminAuditLog).values({
    actorId: actor.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    changes: entry.changes ?? null,
    ip: actor.ip,
  });
}
