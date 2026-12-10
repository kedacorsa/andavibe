import { verify } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import { tenantThemeSchema, VERDE_PACIFICO } from '@andavibe/shared';
import { openSecret } from '@andavibe/shared/secret-box';
import { base32Decode } from '@andavibe/shared/totp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import {
  categories,
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeStops,
  tenants,
  users,
  zones,
} from '../src/schema';
import {
  CALI,
  DEV_SUPERADMIN,
  SAMPLE_GETAWAYS,
  SAMPLE_PLACES,
  SAMPLE_ROUTE,
  testMediaFor,
} from '../seeds/data/cali';
import { CALI_ZONES, EVENT_CATEGORIES, PLACE_CATEGORIES } from '../seeds/data/catalog';
import { assertSafeToSeed, seedDevelopment } from '../seeds/seed';
import { deleteTenant } from './helpers';

const SEED_PASSWORD = 'test-seed-password';
const TOTP = { secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', encryptionKey: Buffer.alloc(32, 3) };
const SEED_OPTIONS = { superadminPassword: SEED_PASSWORD, superadminTotp: TOTP };
const LOCAL_URL = 'postgres://user:pass@localhost:5432/andavibe';

describe('assertSafeToSeed', () => {
  it('refuses to run with NODE_ENV=production', () => {
    expect(() => {
      assertSafeToSeed('production', LOCAL_URL);
    }).toThrow(/nunca corre con NODE_ENV=production/);
  });

  it('refuses a database that is not local', () => {
    expect(() => {
      assertSafeToSeed('development', 'postgres://user:pass@db.example.com:5432/andavibe');
    }).toThrow(/solo corre contra una base local/);
  });

  it('accepts a local database outside production', () => {
    expect(() => {
      assertSafeToSeed('development', LOCAL_URL);
    }).not.toThrow();
    expect(() => {
      assertSafeToSeed(undefined, 'postgres://user:pass@127.0.0.1:5432/andavibe');
    }).not.toThrow();
  });
});

describe('seedDevelopment', () => {
  // The seed runs as the migrator, like pnpm db:seed. Checks read as the API role.
  const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
  const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });
  let tenantId: string;

  beforeAll(async () => {
    await deleteTenant(migrator, CALI.slug);
    expect(await seedDevelopment(migrator, SEED_OPTIONS)).toBe('created');
    const [tenant] = await app.db.select().from(tenants).where(eq(tenants.slug, CALI.slug));
    if (!tenant) throw new Error('cali tenant missing after seed');
    tenantId = tenant.id;
  });

  afterAll(async () => {
    await Promise.all([migrator.close(), app.close()]);
  });

  it('creates Cali with its settings', async () => {
    const [tenant] = await app.db.select().from(tenants).where(eq(tenants.id, tenantId));

    expect(tenant).toMatchObject({
      name: 'Cali',
      status: 'active',
      timezone: 'America/Bogota',
      defaultLocale: 'es',
      locales: ['es', 'en'],
      defaultZoom: 12,
      center: { lng: -76.532, lat: 3.4516 },
      theme: CALI.theme,
    });
    expect(tenantThemeSchema.parse(tenant?.theme)).toEqual(VERDE_PACIFICO);
  });

  it('is idempotent: a second run changes nothing', async () => {
    expect(await seedDevelopment(migrator, SEED_OPTIONS)).toBe('skipped');
  });

  it('loads the approved categories with both translations', async () => {
    const rows = await app.db.execute<{ kind: string; total: number; translated: number }>(sql`
      SELECT c.kind, count(DISTINCT c.id)::int AS total, count(t.id)::int AS translated
      FROM categories c JOIN category_translations t ON t.category_id = c.id
      GROUP BY c.kind ORDER BY c.kind`);

    expect(rows.rows).toEqual([
      { kind: 'event', total: EVENT_CATEGORIES.length, translated: EVENT_CATEGORIES.length * 2 },
      { kind: 'place', total: PLACE_CATEGORIES.length, translated: PLACE_CATEGORIES.length * 2 },
    ]);
    const slugs = await app.db.select({ slug: categories.slug }).from(categories);
    expect(slugs.map((row) => row.slug)).toContain('viewpoint');
  });

  it('creates a dev superadmin with an Argon2id hash of the seed password (D-033)', async () => {
    const [user] = await app.db.select().from(users).where(eq(users.email, DEV_SUPERADMIN.email));

    expect(user).toMatchObject({ isSuperadmin: true, status: 'active' });
    expect(user?.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verify(user?.passwordHash ?? '', SEED_PASSWORD)).toBe(true);
  });

  it('gives the dev superadmin two-factor with the dev secret, encrypted (D-037)', async () => {
    const [user] = await app.db.select().from(users).where(eq(users.email, DEV_SUPERADMIN.email));
    const box = user?.totpSecretEnc ?? '';

    expect(user?.totpEnabledAt).toBeInstanceOf(Date);
    expect(box).toMatch(/^v1./);
    expect(openSecret(box, TOTP.encryptionKey, user?.id ?? '')).toEqual(base32Decode(TOTP.secret));
  });

  it('updates the superadmin password even when Cali already exists', async () => {
    expect(
      await seedDevelopment(migrator, {
        ...SEED_OPTIONS,
        superadminPassword: 'another-dev-password',
      }),
    ).toBe('skipped');
    const [user] = await app.db.select().from(users).where(eq(users.email, DEV_SUPERADMIN.email));

    expect(await verify(user?.passwordHash ?? '', 'another-dev-password')).toBe(true);
    await seedDevelopment(migrator, SEED_OPTIONS);
  });

  it('creates the Cali zones, visible only with Cali set', async () => {
    const withCity = await app.withTenant({ tenantId }, (tx) => tx.select().from(zones));
    const withoutCity = await app.db.select().from(zones);

    expect(withCity.map((zone) => zone.slug).sort()).toEqual(
      CALI_ZONES.map((zone) => zone.slug).sort(),
    );
    expect(withoutCity).toHaveLength(0);
  });

  it('publishes the sample places and getaways, each with both translations and marked test photos', async () => {
    const rows = await app.withTenant({ tenantId }, (tx) =>
      tx
        .select({
          slug: places.slug,
          kind: places.kind,
          status: places.status,
          location: places.location,
          isIconic: places.isIconic,
          travelMinutes: places.travelMinutes,
          credit: media.credit,
          altEs: media.altEs,
          publicId: media.publicId,
        })
        .from(places)
        .innerJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
        .innerJoin(media, eq(media.id, placeMedia.mediaId)),
    );
    const translations = await app.withTenant({ tenantId }, (tx) =>
      tx
        .select({ locale: placeTranslations.locale, hoursText: placeTranslations.hoursText })
        .from(placeTranslations),
    );
    const samples = [...SAMPLE_PLACES, ...SAMPLE_GETAWAYS];

    expect(rows).toHaveLength(samples.length);
    for (const row of rows) {
      const sample = samples.find((place) => place.slug === row.slug);
      const getaway = SAMPLE_GETAWAYS.some((place) => place.slug === row.slug);
      expect(row.status).toBe('published');
      expect(row.location).toEqual(sample?.location);
      expect(row.kind).toBe(getaway ? 'getaway' : 'place');
      expect(row.isIconic).toBe(!getaway);
      expect(row.travelMinutes === null).toBe(!getaway);
      expect(row.credit).toMatch(/^Imagen de prueba./);
      expect(row.altEs).toBe('Imagen de prueba');
      expect(row.publicId).toBe(testMediaFor(row.slug)[0]?.publicId);
    }
    expect(translations.filter((t) => t.locale === 'es')).toHaveLength(samples.length);
    expect(translations.filter((t) => t.locale === 'en')).toHaveLength(samples.length);
    expect(translations.filter((t) => t.hoursText !== null).length).toBe(SAMPLE_PLACES.length * 2);
  });

  it('publishes the sample route with its stops in order', async () => {
    const stops = await app.withTenant({ tenantId }, (tx) =>
      tx
        .select({ status: routes.status, slug: places.slug, position: routeStops.position })
        .from(routes)
        .innerJoin(routeStops, eq(routeStops.routeId, routes.id))
        .innerJoin(places, eq(places.id, routeStops.placeId))
        .where(eq(routes.slug, SAMPLE_ROUTE.slug))
        .orderBy(routeStops.position),
    );

    expect(stops.map((stop) => stop.slug)).toEqual(SAMPLE_ROUTE.stops.map((s) => s.placeSlug));
    expect(stops.every((stop) => stop.status === 'published')).toBe(true);
  });

  it('swaps the test photos of an older seed, and keeps a place that has a real photo', async () => {
    // The old Cristo Rey photo is also used by another place, as the panel allows.
    const [cristo, ermita] = await migrator.withTenant({ tenantId }, async (tx) => {
      const found = await tx
        .select({ id: places.id, slug: places.slug })
        .from(places)
        .where(sql`${places.slug} in ('cristo-rey', 'la-ermita')`);
      return ['cristo-rey', 'la-ermita'].map((slug) => found.find((row) => row.slug === slug));
    });
    if (!cristo || !ermita) throw new Error('sample places missing');
    // An older seed: one test photo with the old credit on Cristo Rey; a real photo on La Ermita.
    await migrator.withTenant({ tenantId }, async (tx) => {
      const [old] = await tx
        .update(media)
        .set({
          publicId: 'andavibe-dev/test/cristo-rey',
          credit: 'MEDIO DE PRUEBA. Solo desarrollo',
        })
        .where(
          sql`${media.id} in (select media_id from place_media where place_id = ${cristo.id} and is_cover)`,
        )
        .returning({ id: media.id });
      if (!old) throw new Error('old test photo missing');
      await tx
        .insert(placeMedia)
        .values({ tenantId, placeId: ermita.id, mediaId: old.id, position: 9 });
      await tx
        .update(media)
        .set({ credit: 'Foto real de la editora' })
        .where(
          sql`${media.id} in (select media_id from place_media where place_id = ${ermita.id} and is_cover)`,
        );
    });

    expect(await seedDevelopment(migrator, SEED_OPTIONS)).toBe('skipped');

    const photos = await app.withTenant({ tenantId }, (tx) =>
      tx
        .select({ placeId: placeMedia.placeId, publicId: media.publicId, credit: media.credit })
        .from(placeMedia)
        .innerJoin(media, eq(media.id, placeMedia.mediaId))
        .orderBy(placeMedia.position),
    );
    const of = (placeId: string) => photos.filter((row) => row.placeId === placeId);
    expect(of(cristo.id).map((row) => row.publicId)).toEqual(
      testMediaFor('cristo-rey').map((photo) => photo.publicId),
    );
    expect(of(ermita.id).map((row) => row.credit)).toContain('Foto real de la editora');
    // The shared old photo stays: La Ermita still uses it.
    expect(of(ermita.id).map((row) => row.publicId)).toContain('andavibe-dev/test/cristo-rey');
  });
});
