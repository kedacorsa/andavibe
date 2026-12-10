import {
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { CONTENT_STATUSES, LOCALES, ROUTE_MODES } from '@andavibe/shared';
import { id, oneOf, tenantIsolation, timestamps } from './columns';
import { tenants, users } from './global';
import { media, places } from './places';

export const routes = pgTable(
  'routes',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    slug: text('slug').notNull(),
    mode: text('mode').notNull(),
    durationMinutes: integer('duration_minutes'),
    distanceKm: numeric('distance_km', { precision: 6, scale: 2 }),
    // The cover may be an illustration.
    coverMediaId: uuid('cover_media_id'),
    status: text('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    unique('routes_tenant_slug_unique').on(t.tenantId, t.slug),
    unique('routes_tenant_id_unique').on(t.tenantId, t.id),
    foreignKey({
      name: 'routes_cover_media_fk',
      columns: [t.tenantId, t.coverMediaId],
      foreignColumns: [media.tenantId, media.id],
    }),
    check('routes_mode_check', oneOf(t.mode, ROUTE_MODES)),
    check('routes_status_check', oneOf(t.status, CONTENT_STATUSES)),
    index('routes_tenant_status_idx').on(t.tenantId, t.status),
    tenantIsolation(t.tenantId),
  ],
);

export const routeTranslations = pgTable(
  'route_translations',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    routeId: uuid('route_id').notNull(),
    locale: text('locale').notNull(),
    name: text('name').notNull(),
    summary: text('summary'),
    description: text('description'),
    ...timestamps,
  },
  (t) => [
    unique('route_translations_tenant_route_locale_unique').on(t.tenantId, t.routeId, t.locale),
    foreignKey({
      name: 'route_translations_route_fk',
      columns: [t.tenantId, t.routeId],
      foreignColumns: [routes.tenantId, routes.id],
    }).onDelete('cascade'),
    check('route_translations_locale_check', oneOf(t.locale, LOCALES)),
    // Public search by name (D-067), like place_translations.
    index('route_translations_name_trgm_idx').using('gin', t.name.op('gin_trgm_ops')),
    tenantIsolation(t.tenantId),
  ],
);

export const routeStops = pgTable(
  'route_stops',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    routeId: uuid('route_id').notNull(),
    placeId: uuid('place_id').notNull(),
    position: integer('position').notNull(),
    ...timestamps,
  },
  (t) => [
    // DEFERRABLE INITIALLY DEFERRED since migration 0008, written by hand (D-051).
    unique('route_stops_tenant_route_position_unique').on(t.tenantId, t.routeId, t.position),
    unique('route_stops_tenant_route_place_unique').on(t.tenantId, t.routeId, t.placeId),
    unique('route_stops_tenant_id_unique').on(t.tenantId, t.id),
    foreignKey({
      name: 'route_stops_route_fk',
      columns: [t.tenantId, t.routeId],
      foreignColumns: [routes.tenantId, routes.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'route_stops_place_fk',
      columns: [t.tenantId, t.placeId],
      foreignColumns: [places.tenantId, places.id],
    }),
    tenantIsolation(t.tenantId),
  ],
);

export const routeStopTranslations = pgTable(
  'route_stop_translations',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    stopId: uuid('stop_id').notNull(),
    locale: text('locale').notNull(),
    note: text('note'),
    ...timestamps,
  },
  (t) => [
    unique('route_stop_translations_tenant_stop_locale_unique').on(t.tenantId, t.stopId, t.locale),
    foreignKey({
      name: 'route_stop_translations_stop_fk',
      columns: [t.tenantId, t.stopId],
      foreignColumns: [routeStops.tenantId, routeStops.id],
    }).onDelete('cascade'),
    check('route_stop_translations_locale_check', oneOf(t.locale, LOCALES)),
    tenantIsolation(t.tenantId),
  ],
);
