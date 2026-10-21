import { and, eq, sql } from 'drizzle-orm';
import { tenantThemeSchema, VERDE_PACIFICO } from '@andavibe/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import {
  categories,
  media,
  placeMedia,
  places,
  placeTranslations,
  tenants,
  users,
  zones,
} from '../src/schema';
import { CALI, DEV_SUPERADMIN, SAMPLE_PLACES } from '../seeds/data/cali';
import { CALI_ZONES, EVENT_CATEGORIES, PLACE_CATEGORIES } from '../seeds/data/catalog';
import { assertSafeToSeed, seedDevelopment } from '../seeds/seed';
import { deleteTenant } from './helpers';

const LOCAL_URL = 'postgres://user:pass@localhost:5432/andavibe';

describe('assertSafeToSeed', () => {
  it('refuses to run with NODE_ENV=production', () => {
    expect(() => {
      assertSafeToSeed('production', LOCAL_URL);
    }).toThrow(/never runs with NODE_ENV=production/);
  });

  it('refuses a database that is not local', () => {
    expect(() => {
      assertSafeToSeed('development', 'postgres://user:pass@db.example.com:5432/andavibe');
    }).toThrow(/only runs against a local database/);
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
    expect(await seedDevelopment(migrator)).toBe('created');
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
    expect(await seedDevelopment(migrator)).toBe('skipped');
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

  it('creates a dev superadmin that cannot sign in yet', async () => {
    const [user] = await app.db.select().from(users).where(eq(users.email, DEV_SUPERADMIN.email));

    expect(user).toMatchObject({ isSuperadmin: true, passwordHash: null, status: 'active' });
  });

  it('creates the Cali zones, visible only with Cali set', async () => {
    const withCity = await app.withTenant({ tenantId }, (tx) => tx.select().from(zones));
    const withoutCity = await app.db.select().from(zones);

    expect(withCity.map((zone) => zone.slug).sort()).toEqual(
      CALI_ZONES.map((zone) => zone.slug).sort(),
    );
    expect(withoutCity).toHaveLength(0);
  });

  it('publishes five sample places, each with both translations and a marked test cover', async () => {
    const rows = await app.withTenant({ tenantId }, (tx) =>
      tx
        .select({
          slug: places.slug,
          status: places.status,
          location: places.location,
          credit: media.credit,
          kind: media.kind,
        })
        .from(places)
        .innerJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
        .innerJoin(media, eq(media.id, placeMedia.mediaId)),
    );
    const translations = await app.withTenant({ tenantId }, (tx) =>
      tx.select({ locale: placeTranslations.locale }).from(placeTranslations),
    );

    expect(rows).toHaveLength(SAMPLE_PLACES.length);
    for (const row of rows) {
      const sample = SAMPLE_PLACES.find((place) => place.slug === row.slug);
      expect(row.status).toBe('published');
      expect(row.location).toEqual(sample?.location);
      expect(row.kind).toBe('photo');
      expect(row.credit).toMatch(/^MEDIO DE PRUEBA/);
    }
    expect(translations.filter((t) => t.locale === 'es')).toHaveLength(SAMPLE_PLACES.length);
    expect(translations.filter((t) => t.locale === 'en')).toHaveLength(SAMPLE_PLACES.length);
  });
});
