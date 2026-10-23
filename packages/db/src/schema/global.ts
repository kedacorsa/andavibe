import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  AUTH_TOKEN_KINDS,
  CATEGORY_KINDS,
  LOCALES,
  OAUTH_PROVIDERS,
  TENANT_STATUSES,
  type TenantTheme,
  USER_STATUSES,
} from '@andavibe/shared';
import { citext, createdAt, geographyPoint, id, oneOf, timestamps } from './columns';

export const tenants = pgTable(
  'tenants',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    status: text('status').notNull().default('draft'),
    defaultLocale: text('default_locale').notNull(),
    locales: text('locales').array().notNull(),
    timezone: text('timezone').notNull(),
    center: geographyPoint('center').notNull(),
    defaultZoom: smallint('default_zoom').notNull(),
    // Validated with tenantThemeSchema before it is written (D-024).
    theme: jsonb('theme').$type<TenantTheme>().notNull(),
    ...timestamps,
  },
  (t) => [
    check('tenants_status_check', oneOf(t.status, TENANT_STATUSES)),
    check('tenants_locales_check', sql`${t.locales} <@ ARRAY[${sql.raw(quoted(LOCALES))}]::text[]`),
    check('tenants_default_locale_check', sql`${t.defaultLocale} = ANY (${t.locales})`),
  ],
);

function quoted(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(', ');
}

export const users = pgTable(
  'users',
  {
    id: id(),
    email: citext('email').notNull().unique(),
    // Null for accounts that only sign in with Google, and for the dev superadmin until sprint 1.
    passwordHash: text('password_hash'),
    name: text('name').notNull(),
    locale: text('locale').notNull().default('es'),
    isSuperadmin: boolean('is_superadmin').notNull().default(false),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    // Encrypted with AES-256-GCM in the API (D-037). Null until two-factor setup.
    totpSecretEnc: text('totp_secret_enc'),
    // Null while the secret is not confirmed with a code.
    totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
    // Last 30-second step accepted, so a code never works twice.
    totpLastStep: bigint('totp_last_step', { mode: 'number' }),
    status: text('status').notNull().default('active'),
    ...timestamps,
  },
  (t) => [
    check('users_locale_check', oneOf(t.locale, LOCALES)),
    check('users_status_check', oneOf(t.status, USER_STATUSES)),
  ],
);

export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerUserId: text('provider_user_id').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('oauth_accounts_provider_user_unique').on(t.provider, t.providerUserId),
    check('oauth_accounts_provider_check', oneOf(t.provider, OAUTH_PROVIDERS)),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Only the hash is stored, never the token.
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    // Null for public users. Staff sessions expire after this many idle seconds (D-029).
    idleTimeoutSeconds: integer('idle_timeout_seconds'),
    // Set when the session passed two-factor; staff sessions without it stay out of the panel (D-037).
    mfaVerifiedAt: timestamp('mfa_verified_at', { withTimezone: true }),
    ip: inet('ip'),
    userAgent: text('user_agent'),
    ...timestamps,
  },
  (t) => [index('sessions_expires_at_idx').on(t.expiresAt)],
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [check('auth_tokens_kind_check', oneOf(t.kind, AUTH_TOKEN_KINDS))],
);

export const categories = pgTable(
  'categories',
  {
    id: id(),
    kind: text('kind').notNull(),
    slug: text('slug').notNull(),
    icon: text('icon'),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique('categories_kind_slug_unique').on(t.kind, t.slug),
    check('categories_kind_check', oneOf(t.kind, CATEGORY_KINDS)),
  ],
);

export const categoryTranslations = pgTable(
  'category_translations',
  {
    id: id(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    name: text('name').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('category_translations_category_locale_unique').on(t.categoryId, t.locale),
    check('category_translations_locale_check', oneOf(t.locale, LOCALES)),
  ],
);

/** Global superadmin actions. The API may only insert. */
export const adminAuditLog = pgTable('admin_audit_log', {
  id: id(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  changes: jsonb('changes'),
  ip: inet('ip'),
  createdAt: createdAt(),
});
