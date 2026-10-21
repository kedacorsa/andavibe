import { sql } from 'drizzle-orm';
import {
  check,
  index,
  inet,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { MEMBERSHIP_ROLES } from '@andavibe/shared';
import { createdAt, id, oneOf, tenantIsolation, timestamps } from './columns';
import { tenants, users } from './global';

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('memberships_tenant_user_unique').on(t.tenantId, t.userId),
    check('memberships_role_check', oneOf(t.role, MEMBERSHIP_ROLES)),
    tenantIsolation(t.tenantId),
    // Lets a user list their own cities at sign-in. Read only, and only while no city is set:
    // with a city set, tenant_isolation alone decides what is visible (D-015).
    pgPolicy('own_memberships', {
      for: 'select',
      using: sql`${t.userId} = NULLIF(current_setting('app.user_id', true), '')::uuid AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL`,
    }),
  ],
);

/** City panel actions. The API may only insert and read. */
export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    changes: jsonb('changes'),
    ip: inet('ip'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_tenant_created_at_idx').on(t.tenantId, t.createdAt.desc()),
    tenantIsolation(t.tenantId),
  ],
);
