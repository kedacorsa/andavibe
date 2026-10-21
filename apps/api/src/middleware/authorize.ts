import { type Action, can, type StaffRole } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../app';
import type { SessionUser, TenantContext } from '../lib/context';
import { AppError } from '../lib/errors';
import { findMembershipRole } from '../modules/members/members.repo';

async function staffRoleOf(
  deps: Pick<AppDeps, 'db'>,
  user: SessionUser,
  tenant: TenantContext | undefined,
): Promise<StaffRole | null> {
  // The superadmin acts as admin in any city, plus the platform (docs/05-permisos.md).
  if (user.isSuperadmin) return 'superadmin';
  if (!tenant) return null;
  const role = await deps.db.withTenant({ tenantId: tenant.id, userId: user.id }, (tx) =>
    findMembershipRole(tx, tenant.id, user.id),
  );
  // Business and guide exist in the model but have no permissions until phase 3.
  return role === 'editor' || role === 'admin' ? role : null;
}

/**
 * Checks the session user's role against permissions.ts for this city (control 7).
 * No session answers 401; a role that does not allow the action answers 403.
 */
export function authorize(deps: Pick<AppDeps, 'db'>, action: Action): RequestHandler {
  return async (_req, res, next) => {
    const session = res.locals.session;
    if (!session) throw new AppError('unauthenticated');
    const role = await staffRoleOf(deps, session.user, res.locals.tenant);
    if (!role || !can(role, action)) throw new AppError('forbidden');
    res.locals.role = role;
    next();
  };
}
