/**
 * Who can do what, as one table of action by role (docs/05-permisos.md, rule 6).
 * The API enforces it; the admin only uses it to hide buttons. It must match the matrix
 * in 05-permisos.md. Business and guide roles have no permissions until phase 3.
 *
 * "Propio" actions (for example deleting an unused image one uploaded) are listed here for
 * the editor, and the API also checks that the resource belongs to the session user.
 */
export const STAFF_ROLES = ['editor', 'admin', 'superadmin'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const EDITOR_UP = ['editor', 'admin', 'superadmin'] as const;
const ADMIN_UP = ['admin', 'superadmin'] as const;
const SUPERADMIN = ['superadmin'] as const;

export const PERMISSIONS = {
  // Places, getaways and routes
  'content.viewDrafts': EDITOR_UP,
  'content.edit': EDITOR_UP,
  'content.publish': EDITOR_UP,
  'content.archive': EDITOR_UP,
  'content.delete': SUPERADMIN,
  // Events
  'events.edit': EDITOR_UP,
  'events.review': EDITOR_UP,
  'events.ingest': EDITOR_UP,
  'eventSources.manage': ADMIN_UP,
  // Media
  'media.upload': EDITOR_UP,
  'media.edit': EDITOR_UP,
  'media.deleteOwn': EDITOR_UP,
  'media.deleteAny': ADMIN_UP,
  // City
  'dashboard.view': EDITOR_UP,
  'zones.manage': ADMIN_UP,
  'members.manage': ADMIN_UP,
  'stats.view': ADMIN_UP,
  'audit.view': ADMIN_UP,
  'settings.manage': ADMIN_UP,
  // Platform
  'platform.tenants': SUPERADMIN,
  'platform.categories': SUPERADMIN,
  'platform.audit': SUPERADMIN,
} as const satisfies Record<string, readonly StaffRole[]>;

export type Action = keyof typeof PERMISSIONS;

export function can(role: StaffRole, action: Action): boolean {
  return (PERMISSIONS[action] as readonly StaffRole[]).includes(role);
}
