import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  CONTENT_STATUSES,
  LOCALES,
  MAX_MEDIA_BYTES,
  MEDIA_FORMATS,
  MEDIA_KINDS,
  MEDIA_LICENSES,
  PLACE_KINDS,
} from '@andavibe/shared';
import { geographyPoint, id, oneOf, tenantIsolation, timestamps } from './columns';
import { categories, tenants, users } from './global';

export const zones = pgTable(
  'zones',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    slug: text('slug').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique('zones_tenant_slug_unique').on(t.tenantId, t.slug),
    unique('zones_tenant_id_unique').on(t.tenantId, t.id),
    tenantIsolation(t.tenantId),
  ],
);

export const zoneTranslations = pgTable(
  'zone_translations',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    zoneId: uuid('zone_id').notNull(),
    locale: text('locale').notNull(),
    name: text('name').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('zone_translations_tenant_zone_locale_unique').on(t.tenantId, t.zoneId, t.locale),
    foreignKey({
      name: 'zone_translations_zone_fk',
      columns: [t.tenantId, t.zoneId],
      foreignColumns: [zones.tenantId, zones.id],
    }).onDelete('cascade'),
    check('zone_translations_locale_check', oneOf(t.locale, LOCALES)),
    tenantIsolation(t.tenantId),
  ],
);

export const places = pgTable(
  'places',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    slug: text('slug').notNull(),
    kind: text('kind').notNull().default('place'),
    // Category and location may be missing while the place is a draft (D-036).
    categoryId: uuid('category_id').references(() => categories.id),
    zoneId: uuid('zone_id'),
    location: geographyPoint('location'),
    address: text('address'),
    isIconic: boolean('is_iconic').notNull().default(false),
    isFree: boolean('is_free').notNull().default(false),
    visitMinutes: integer('visit_minutes'),
    travelMinutes: integer('travel_minutes'),
    websiteUrl: text('website_url'),
    status: text('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    unique('places_tenant_slug_unique').on(t.tenantId, t.slug),
    unique('places_tenant_id_unique').on(t.tenantId, t.id),
    foreignKey({
      name: 'places_zone_fk',
      columns: [t.tenantId, t.zoneId],
      foreignColumns: [zones.tenantId, zones.id],
    }),
    check('places_kind_check', oneOf(t.kind, PLACE_KINDS)),
    check('places_status_check', oneOf(t.status, CONTENT_STATUSES)),
    check('places_travel_minutes_check', sql`${t.travelMinutes} IS NULL OR ${t.kind} = 'getaway'`),
    check(
      'places_complete_unless_draft_check',
      sql`${t.status} = 'draft' OR (${t.categoryId} IS NOT NULL AND ${t.location} IS NOT NULL)`,
    ),
    index('places_tenant_status_kind_idx').on(t.tenantId, t.status, t.kind),
    index('places_location_idx').using('gist', t.location),
    tenantIsolation(t.tenantId),
  ],
);

export const placeTranslations = pgTable(
  'place_translations',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    placeId: uuid('place_id').notNull(),
    locale: text('locale').notNull(),
    name: text('name').notNull(),
    // The rest may stay empty while the place is a draft; the API checks them on publish.
    summary: text('summary'),
    whyGo: text('why_go'),
    howToGet: text('how_to_get'),
    whatToDo: text('what_to_do'),
    hoursText: text('hours_text'),
    costText: text('cost_text'),
    bestTime: text('best_time'),
    safetyTip: text('safety_tip'),
    ...timestamps,
  },
  (t) => [
    unique('place_translations_tenant_place_locale_unique').on(t.tenantId, t.placeId, t.locale),
    foreignKey({
      name: 'place_translations_place_fk',
      columns: [t.tenantId, t.placeId],
      foreignColumns: [places.tenantId, places.id],
    }).onDelete('cascade'),
    check('place_translations_locale_check', oneOf(t.locale, LOCALES)),
    check('place_translations_summary_length_check', sql`char_length(${t.summary}) <= 160`),
    index('place_translations_name_trgm_idx').using('gin', t.name.op('gin_trgm_ops')),
    tenantIsolation(t.tenantId),
  ],
);

export const media = pgTable(
  'media',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    publicId: text('public_id').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    // Confirmed with Cloudinary when the image is registered, never taken from the browser (D-038).
    format: text('format').notNull(),
    bytes: integer('bytes').notNull(),
    kind: text('kind').notNull(),
    // Without credit and license an image is not stored.
    credit: text('credit').notNull(),
    license: text('license').notNull(),
    sourceUrl: text('source_url'),
    altEs: text('alt_es'),
    altEn: text('alt_en'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    unique('media_tenant_public_id_unique').on(t.tenantId, t.publicId),
    unique('media_tenant_id_unique').on(t.tenantId, t.id),
    check('media_kind_check', oneOf(t.kind, MEDIA_KINDS)),
    check('media_format_check', oneOf(t.format, MEDIA_FORMATS)),
    check('media_bytes_check', sql`${t.bytes} BETWEEN 0 AND ${sql.raw(String(MAX_MEDIA_BYTES))}`),
    check('media_license_check', oneOf(t.license, MEDIA_LICENSES)),
    check('media_credit_check', sql`btrim(${t.credit}) <> ''`),
    tenantIsolation(t.tenantId),
  ],
);

export const placeMedia = pgTable(
  'place_media',
  {
    id: id(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    placeId: uuid('place_id').notNull(),
    mediaId: uuid('media_id').notNull(),
    position: integer('position').notNull().default(0),
    isCover: boolean('is_cover').notNull().default(false),
    ...timestamps,
  },
  (t) => [
    unique('place_media_tenant_place_media_unique').on(t.tenantId, t.placeId, t.mediaId),
    foreignKey({
      name: 'place_media_place_fk',
      columns: [t.tenantId, t.placeId],
      foreignColumns: [places.tenantId, places.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'place_media_media_fk',
      columns: [t.tenantId, t.mediaId],
      foreignColumns: [media.tenantId, media.id],
    }),
    // One cover per place.
    uniqueIndex('place_media_one_cover_idx')
      .on(t.tenantId, t.placeId)
      .where(sql`${t.isCover}`),
    tenantIsolation(t.tenantId),
  ],
);
