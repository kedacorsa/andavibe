import type { StaffRole } from '@andavibe/shared';
import type { Logger } from './logger';

/** The city resolved from the route by the tenant middleware. */
export interface TenantContext {
  id: string;
  slug: string;
  defaultLocale: string;
  locales: string[];
  /** IANA zone: interaction days are counted in the city's own calendar (D-082). */
  timezone: string;
}

/** The signed-in user, set by the session middleware. */
export interface SessionUser {
  id: string;
  isSuperadmin: boolean;
  locale: string;
}

export interface SessionContext {
  id: string;
  /** The session passed two-factor (D-037). */
  mfaVerified: boolean;
  user: SessionUser;
}

declare global {
  // Express keeps per-request state in res.locals; these are the keys the API sets.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      requestId?: string;
      log?: Logger;
      tenant?: TenantContext;
      session?: SessionContext;
      role?: StaffRole;
      input?: { params?: unknown; query?: unknown; body?: unknown };
    }
  }
}

/** The tenant of a city route. Only call it behind the tenant middleware. */
export function tenantOf(res: { locals: Express.Locals }): TenantContext {
  const tenant = res.locals.tenant;
  if (!tenant) throw new Error('tenant middleware missing on this route');
  return tenant;
}
