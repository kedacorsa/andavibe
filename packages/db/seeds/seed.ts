import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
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
  routes,
  routeStops,
  routeStopTranslations,
  routeTranslations,
  tenants,
  users,
  zones,
  zoneTranslations,
} from '../src/schema';
import {
  CALI,
  DEV_SUPERADMIN,
  type PlaceDetails,
  SAMPLE_DETAILS,
  SAMPLE_GETAWAYS,
  SAMPLE_PLACES,
  SAMPLE_ROUTE,
  type SampleGetaway,
  type SamplePlace,
  TEST_MEDIA_CREDIT,
  testMediaFor,
} from './data/cali';
import { CALI_ZONES, CATEGORIES } from './data/catalog';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** The seed is development data only (D-017). Both checks must pass before it touches a database. */
export function assertSafeToSeed(nodeEnv: string | undefined, connectionString: string): void {
  if (nodeEnv === 'production') {
    throw new Error('El seed es solo para desarrollo: nunca corre con NODE_ENV=production.');
  }
  const { hostname } = new URL(connectionString);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`El seed solo corre contra una base local, no contra ${hostname}.`);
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
  const [city] = existing;
  if (city) {
    // The city is there, but the superadmin password and two-factor are set on every run,
    // and the sample content catches up with this version of the seed (D-070).
    const superadminId = await client.db.transaction((tx) => seedSuperadmin(tx, superadmin));
    await client.withTenant({ tenantId: city.id }, async (tx) => {
      const refs = { ...(await existingRefs(tx, city.id)), superadminId };
      await syncSampleContent(tx, city.id, refs);
    });
    return 'skipped';
  }

  // One transaction for everything: a failure leaves nothing half loaded.
  const tenantId = randomUUID();
  await client.withTenant({ tenantId }, async (tx) => {
    const categoryIds = await seedCategories(tx);
    const superadminId = await seedSuperadmin(tx, superadmin);
    await tx.insert(tenants).values({ ...CALI, id: tenantId, locales: [...CALI.locales] });
    const zoneIds = await seedZones(tx, tenantId);
    await syncSampleContent(tx, tenantId, { categoryIds, zoneIds, superadminId });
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

/** Category and zone ids of a city that is already there, keyed like the seed keys them. */
async function existingRefs(tx: Tx, tenantId: string): Promise<Omit<PlaceRefs, 'superadminId'>> {
  const categoryRows = await tx
    .select({ id: categories.id, kind: categories.kind, slug: categories.slug })
    .from(categories);
  const zoneRows = await tx
    .select({ id: zones.id, slug: zones.slug })
    .from(zones)
    .where(eq(zones.tenantId, tenantId));
  return {
    categoryIds: new Map(categoryRows.map((row) => [`${row.kind}:${row.slug}`, row.id])),
    zoneIds: new Map(zoneRows.map((row) => [row.slug, row.id])),
  };
}

/**
 * Sample places, getaways and the sample route. What is missing is created; what exists keeps
 * its edits, except test photos from an older seed, which are swapped for the current ones,
 * and practical fields left empty, which are filled.
 */
async function syncSampleContent(tx: Tx, tenantId: string, refs: PlaceRefs): Promise<void> {
  const samples: (SamplePlace | SampleGetaway)[] = [...SAMPLE_PLACES, ...SAMPLE_GETAWAYS];
  const placeIds = new Map<string, string>();
  for (const sample of samples) {
    const [found] = await tx
      .select({ id: places.id })
      .from(places)
      .where(eq(places.slug, sample.slug));
    if (found) {
      await refreshTestMedia(tx, tenantId, found.id, sample.slug, refs.superadminId);
      await fillDetails(tx, found.id, SAMPLE_DETAILS[sample.slug]);
      placeIds.set(sample.slug, found.id);
    } else {
      placeIds.set(sample.slug, await insertSamplePlace(tx, tenantId, sample, refs));
    }
  }
  await insertSampleRoute(tx, tenantId, placeIds, refs.superadminId);
}

const isGetaway = (sample: SamplePlace | SampleGetaway): sample is SampleGetaway =>
  'travelMinutes' in sample;

async function insertSamplePlace(
  tx: Tx,
  tenantId: string,
  sample: SamplePlace | SampleGetaway,
  refs: PlaceRefs,
): Promise<string> {
  const getaway = isGetaway(sample);
  const [place] = await tx
    .insert(places)
    .values({
      tenantId,
      slug: sample.slug,
      kind: getaway ? 'getaway' : 'place',
      categoryId: required(refs.categoryIds, `place:${sample.categorySlug}`),
      zoneId: required(refs.zoneIds, sample.zoneSlug),
      location: sample.location,
      isIconic: !getaway,
      isFree: sample.isFree,
      visitMinutes: sample.visitMinutes,
      travelMinutes: getaway ? sample.travelMinutes : null,
      status: 'published',
      publishedAt: new Date(),
      createdBy: refs.superadminId,
      updatedBy: refs.superadminId,
    })
    .returning({ id: places.id });
  if (!place) throw new Error(`Place ${sample.slug} was not saved`);

  await tx.insert(placeTranslations).values(
    LOCALES.map((locale) => ({
      tenantId,
      placeId: place.id,
      locale,
      ...sample.texts[locale],
      ...SAMPLE_DETAILS[sample.slug]?.[locale],
      whatToDo: getaway ? sample.whatToDo[locale] : null,
    })),
  );
  await insertTestMedia(tx, tenantId, place.id, sample.slug, refs.superadminId);
  return place.id;
}

async function insertTestMedia(
  tx: Tx,
  tenantId: string,
  placeId: string,
  slug: string,
  superadminId: string,
): Promise<void> {
  for (const [position, photo] of testMediaFor(slug).entries()) {
    const [row] = await tx
      .insert(media)
      .values({ tenantId, createdBy: superadminId, ...photo })
      .returning({ id: media.id });
    if (!row) throw new Error(`Media for ${slug} was not saved`);
    await tx
      .insert(placeMedia)
      .values({ tenantId, placeId, mediaId: row.id, position, isCover: position === 0 });
  }
}

/** Test credits of this seed and of the one before it (D-070). */
const isTestCredit = (credit: string) =>
  credit.startsWith(TEST_MEDIA_CREDIT) || credit.startsWith('MEDIO DE PRUEBA');

/** Swaps outdated test photos. A place with any real photo is left alone. */
async function refreshTestMedia(
  tx: Tx,
  tenantId: string,
  placeId: string,
  slug: string,
  superadminId: string,
): Promise<void> {
  const current = await tx
    .select({ id: media.id, publicId: media.publicId, credit: media.credit })
    .from(placeMedia)
    .innerJoin(media, eq(media.id, placeMedia.mediaId))
    .where(eq(placeMedia.placeId, placeId))
    .orderBy(placeMedia.position);
  if (!current.every((row) => isTestCredit(row.credit))) return;
  const wanted = testMediaFor(slug).map((photo) => photo.publicId);
  if (JSON.stringify(current.map((row) => row.publicId)) === JSON.stringify(wanted)) return;
  await tx.delete(placeMedia).where(eq(placeMedia.placeId, placeId));
  // Another place or a route may use the same photo from the library: it stays then.
  const ids = current.map((row) => row.id);
  if (ids.length > 0) {
    await tx
      .delete(media)
      .where(
        and(
          inArray(media.id, ids),
          sql`not exists (select 1 from place_media where place_media.media_id = ${media.id})`,
          sql`not exists (select 1 from routes where routes.cover_media_id = ${media.id})`,
        ),
      );
  }
  await insertTestMedia(tx, tenantId, placeId, slug, superadminId);
}

/** Fills the practical fields that are still empty; never overwrites an edit. */
async function fillDetails(
  tx: Tx,
  placeId: string,
  details: Record<string, PlaceDetails> | undefined,
): Promise<void> {
  if (!details) return;
  const rows = await tx
    .select()
    .from(placeTranslations)
    .where(eq(placeTranslations.placeId, placeId));
  for (const row of rows) {
    const wanted = details[row.locale];
    if (!wanted) continue;
    await tx
      .update(placeTranslations)
      .set({
        hoursText: row.hoursText ?? wanted.hoursText,
        costText: row.costText ?? wanted.costText,
        bestTime: row.bestTime ?? wanted.bestTime,
        safetyTip: row.safetyTip ?? wanted.safetyTip ?? null,
      })
      .where(eq(placeTranslations.id, row.id));
  }
}

/** The sample route, once, with its cover from the first stop's cover photo. */
async function insertSampleRoute(
  tx: Tx,
  tenantId: string,
  placeIds: Map<string, string>,
  superadminId: string,
): Promise<void> {
  const [found] = await tx
    .select({ id: routes.id })
    .from(routes)
    .where(eq(routes.slug, SAMPLE_ROUTE.slug));
  if (found) return;
  const coverPlace = required(placeIds, SAMPLE_ROUTE.coverPlace);
  const [cover] = await tx
    .select({ id: placeMedia.mediaId })
    .from(placeMedia)
    .where(and(eq(placeMedia.placeId, coverPlace), eq(placeMedia.isCover, true)));
  const [route] = await tx
    .insert(routes)
    .values({
      tenantId,
      slug: SAMPLE_ROUTE.slug,
      mode: SAMPLE_ROUTE.mode,
      durationMinutes: SAMPLE_ROUTE.durationMinutes,
      distanceKm: SAMPLE_ROUTE.distanceKm,
      coverMediaId: cover?.id ?? null,
      status: 'published',
      publishedAt: new Date(),
      createdBy: superadminId,
      updatedBy: superadminId,
    })
    .returning({ id: routes.id });
  if (!route) throw new Error('Sample route was not saved');
  await tx.insert(routeTranslations).values(
    LOCALES.map((locale) => ({
      tenantId,
      routeId: route.id,
      locale,
      ...SAMPLE_ROUTE.texts[locale],
    })),
  );
  for (const [index, stop] of SAMPLE_ROUTE.stops.entries()) {
    const [row] = await tx
      .insert(routeStops)
      .values({
        tenantId,
        routeId: route.id,
        placeId: required(placeIds, stop.placeSlug),
        position: index + 1,
      })
      .returning({ id: routeStops.id });
    if (!row) throw new Error('Sample stop was not saved');
    await tx
      .insert(routeStopTranslations)
      .values(
        LOCALES.map((locale) => ({ tenantId, stopId: row.id, locale, note: stop.note[locale] })),
      );
  }
}

function required(ids: Map<string, string>, key: string): string {
  const id = ids.get(key);
  if (!id) throw new Error(`Seed data refers to a missing entry: ${key}`);
  return id;
}
