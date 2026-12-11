import { sql } from 'drizzle-orm';
import {
  check,
  date,
  foreignKey,
  integer,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { INTERACTION_KINDS, TARGET_TYPES } from '@andavibe/shared';
import { createdAt, id, oneOf, tenantIsolation } from './columns';
import { tenants, users } from './global';
import { places } from './places';

/**
 * Rows that belong to one user: on top of the city, the row must be the user's own. It is
 * RESTRICTIVE, so it narrows tenant_isolation and never opens rows on its own (rule 6).
 */
function ownRows(userId: AnyPgColumn) {
  const currentUser = sql`NULLIF(current_setting('app.user_id', true), '')::uuid`;
  return pgPolicy('own_rows', {
    as: 'restrictive',
    for: 'all',
    using: sql`${userId} = ${currentUser}`,
    withCheck: sql`${userId} = ${currentUser}`,
  });
}

/** Saved places and routes (D-080). target_id points to several tables, so it has no key. */
export const favorites = pgTable(
  'favorites',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('favorites_tenant_user_target_unique').on(
      t.tenantId,
      t.userId,
      t.targetType,
      t.targetId,
    ),
    check('favorites_target_type_check', oneOf(t.targetType, TARGET_TYPES)),
    tenantIsolation(t.tenantId),
    ownRows(t.userId),
  ],
);

/** "Been there". Leaves with the user and with the place. */
export const visits = pgTable(
  'visits',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    placeId: uuid('place_id').notNull(),
    visitedAt: timestamp('visited_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('visits_tenant_user_place_unique').on(t.tenantId, t.userId, t.placeId),
    foreignKey({
      name: 'visits_place_fk',
      columns: [t.tenantId, t.placeId],
      foreignColumns: [places.tenantId, places.id],
    }).onDelete('cascade'),
    tenantIsolation(t.tenantId),
    ownRows(t.userId),
  ],
);

/** Anonymous counts per day: no user, no IP (docs/02-modelo-de-datos.md, D-082). */
export const interactionsDaily = pgTable(
  'interactions_daily',
  {
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    day: date('day').notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    kind: text('kind').notNull(),
    count: integer('count').notNull(),
  },
  (t) => [
    primaryKey({
      name: 'interactions_daily_pk',
      columns: [t.tenantId, t.day, t.targetType, t.targetId, t.kind],
    }),
    check('interactions_daily_target_type_check', oneOf(t.targetType, TARGET_TYPES)),
    check('interactions_daily_kind_check', oneOf(t.kind, INTERACTION_KINDS)),
    check('interactions_daily_count_check', sql`${t.count} >= 0`),
    tenantIsolation(t.tenantId),
  ],
);
