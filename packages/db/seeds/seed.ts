import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { ARGON2_OPTIONS, LOCALES } from '@andavibe/shared';
import { sealSecret } from '@andavibe/shared/secret-box';
import { base32Decode } from '@andavibe/shared/totp';
import { hash } from '@node-rs/argon2';
import type { DbClient, Tx } from '../src/client';
import {
  categories,
  categoryTranslations,
  media,
  placeMedia,
  places,
  placeTranslations,
  tenants,
  users,
  zones,
  zoneTranslations,
} from '../src/schema';
import { CALI, DEV_SUPERADMIN, SAMPLE_PLACES, testMediaFor } from './data/cali';
import { CALI_ZONES, CATEGORIES } from './data/catalog';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** The seed is development data only (D-017). Both checks must pass before it touches a database. */
export function assertSafeToSeed(nodeEnv: string | undefined, connectionString: string): void {
  if (nodeEnv === 'production') {
    throw new Error('The seed is for development only and never runs with NODE_ENV=production.');
  }
  const { hostname } = new URL(connectionString);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`The seed only runs against a local database, not ${hostname}.`);
  }
}

export type SeedResult = 'created' | 'skipped';

export interface SeedOptions {
  /** Hashed with Argon2id; comes from SEED_SUPERADMIN_PASSWORD (D-033). */
  superadminPassword: string;
  /**
   * Two-factor for the dev superadmin, from SEED_SUPERADMIN_TOTP_SECRET (base32) and
   * TOTP_ENCRYPTION_KEY, the same key as the API (D-037).
   */
  superadminTotp: { secret: string; encryptionKey: Buffer };
}

export async function seedDevelopment(client: DbClient, options: SeedOptions): Promise<SeedResult> {
  const passwordHash = await hash(options.superadminPassword, ARGON2_OPTIONS);
  const superadmin = { passwordHash, totp: options.superadminTotp };
  const existing = await client.db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, CALI.slug));
  if (existing.length > 0) {
    // The city is there, but the superadmin password and two-factor are set on every run.
    await client.db.transaction((tx) => seedSuperadmin(tx, superadmin));
    return 'skipped';
  }

  // One transaction for everything: a failure leaves nothing half loaded.
  const tenantId = randomUUID();
  await client.withTenant({ tenantId }, async (tx) => {
    const categoryIds = await seedCategories(tx);
    const superadminId = await seedSuperadmin(tx, superadmin);
    await tx.insert(tenants).values({ ...CALI, id: tenantId, locales: [...CALI.locales] });
    const zoneIds = await seedZones(tx, tenantId);
    await seedPlaces(tx, tenantId, { categoryIds, zoneIds, superadminId });
  });
  return 'created';
}

/** Global catalog: upserted, so it can already exist from another city. */
async function seedCategories(tx: Tx): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const { kind, entries } of CATEGORIES) {
    for (const [position, entry] of entries.entries()) {
      const [row] = await tx
        .insert(categories)
        .values({ kind, slug: entry.slug, position })
        .onConflictDoUpdate({ target: [categories.kind, categories.slug], set: { position } })
        .returning({ id: categories.id });
      if (!row) throw new Error(`Category ${entry.slug} was not saved`);
      ids.set(`${kind}:${entry.slug}`, row.id);
      await tx
        .insert(categoryTranslations)
        .values(
          LOCALES.map((locale) => ({ categoryId: row.id, locale, name: entry.names[locale] })),
        )
        .onConflictDoNothing();
    }
  }
  return ids;
}

/**
 * The dev superadmin, with its password reset to SEED_SUPERADMIN_PASSWORD (D-033) and
 * two-factor active with the dev secret, so it can sign in locally and in Playwright (D-037).
 */
async function seedSuperadmin(
  tx: Tx,
  input: { passwordHash: string; totp: SeedOptions['superadminTotp'] },
): Promise<string> {
  const { passwordHash } = input;
  const [row] = await tx
    .insert(users)
    .values({
      email: DEV_SUPERADMIN.email,
      name: DEV_SUPERADMIN.name,
      passwordHash,
      isSuperadmin: true,
      emailVerifiedAt: new Date(),
    })
    .onConflictDoUpdate({ target: users.email, set: { name: DEV_SUPERADMIN.name, passwordHash } })
    .returning({ id: users.id });
  if (!row) throw new Error('Superadmin was not saved');
  await tx
    .update(users)
    .set({
      totpSecretEnc: sealSecret(base32Decode(input.totp.secret), input.totp.encryptionKey, row.id),
      totpEnabledAt: new Date(),
      totpLastStep: null,
    })
    .where(eq(users.id, row.id));
  return row.id;
}

async function seedZones(tx: Tx, tenantId: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const [position, entry] of CALI_ZONES.entries()) {
    const [row] = await tx
      .insert(zones)
      .values({ tenantId, slug: entry.slug, position })
      .returning({ id: zones.id });
    if (!row) throw new Error(`Zone ${entry.slug} was not saved`);
    ids.set(entry.slug, row.id);
    await tx
      .insert(zoneTranslations)
      .values(
        LOCALES.map((locale) => ({ tenantId, zoneId: row.id, locale, name: entry.names[locale] })),
      );
  }
  return ids;
}

interface PlaceRefs {
  categoryIds: Map<string, string>;
  zoneIds: Map<string, string>;
  superadminId: string;
}

async function seedPlaces(tx: Tx, tenantId: string, refs: PlaceRefs): Promise<void> {
  const now = new Date();
  for (const sample of SAMPLE_PLACES) {
    const [place] = await tx
      .insert(places)
      .values({
        tenantId,
        slug: sample.slug,
        kind: 'place',
        categoryId: required(refs.categoryIds, `place:${sample.categorySlug}`),
        zoneId: required(refs.zoneIds, sample.zoneSlug),
        location: sample.location,
        isIconic: true,
        isFree: sample.isFree,
        visitMinutes: sample.visitMinutes,
        status: 'published',
        publishedAt: now,
        createdBy: refs.superadminId,
        updatedBy: refs.superadminId,
      })
      .returning({ id: places.id });
    if (!place) throw new Error(`Place ${sample.slug} was not saved`);

    await tx
      .insert(placeTranslations)
      .values(
        LOCALES.map((locale) => ({ tenantId, placeId: place.id, locale, ...sample.texts[locale] })),
      );

    const [cover] = await tx
      .insert(media)
      .values({ tenantId, createdBy: refs.superadminId, ...testMediaFor(sample.slug) })
      .returning({ id: media.id });
    if (!cover) throw new Error(`Media for ${sample.slug} was not saved`);

    await tx
      .insert(placeMedia)
      .values({ tenantId, placeId: place.id, mediaId: cover.id, position: 0, isCover: true });
  }
}

function required(ids: Map<string, string>, key: string): string {
  const id = ids.get(key);
  if (!id) throw new Error(`Seed data refers to a missing entry: ${key}`);
  return id;
}
