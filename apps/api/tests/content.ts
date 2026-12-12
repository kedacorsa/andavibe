import {
  categories,
  type DbClient,
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeStops,
  routeStopTranslations,
  routeTranslations,
} from '@andavibe/db';
import { deleteUserRowsOfCity } from '@andavibe/db/testing';
import { and, eq, sql } from 'drizzle-orm';
import { createEmptyCity, removeEmptyCity } from './fixtures';

// A fictitious city with enough published content to test lists, filters, fallback and routes.
// Written as the migrator inside the city's RLS scope, like the seed.

export const READ_CITY = 'test-read-city';
export const BULK_PLACES = 60;

export interface ReadCity {
  tenantId: string;
}

const CITY_TABLES = [
  'interactions_daily',
  'route_stop_translations',
  'route_stops',
  'route_translations',
  'routes',
  'place_media',
  'place_translations',
  'places',
  'media',
  'zone_translations',
  'zones',
  'memberships',
  'audit_log',
] as const;

export async function removeCityWithContent(migrator: DbClient, slug: string): Promise<void> {
  const rows = await migrator.db.execute<{ id: string }>(
    sql`SELECT id FROM tenants WHERE slug = ${slug}`,
  );
  const tenantId = rows.rows[0]?.id;
  if (!tenantId) return;
  await migrator.withTenant({ tenantId }, async (tx) => {
    await deleteUserRowsOfCity(tx);
    for (const table of CITY_TABLES) {
      await tx.execute(sql`DELETE FROM ${sql.identifier(table)}`);
    }
  });
  await removeEmptyCity(migrator, slug);
}

export async function createReadCity(migrator: DbClient): Promise<ReadCity> {
  await removeCityWithContent(migrator, READ_CITY);
  const tenantId = await createEmptyCity(migrator, READ_CITY, 'active');
  const [category] = await migrator.db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, 'place'), eq(categories.slug, 'viewpoint')));
  if (!category) throw new Error('Seed category viewpoint missing');

  await migrator.withTenant({ tenantId }, async (tx) => {
    const published = new Date('2026-01-01T00:00:00.000Z');
    const addPlace = async (input: {
      slug: string;
      kind?: 'place' | 'getaway' | 'stop';
      status?: 'draft' | 'published';
      locales?: ('es' | 'en')[];
      lng?: number;
    }) => {
      const [row] = await tx
        .insert(places)
        .values({
          tenantId,
          slug: input.slug,
          kind: input.kind ?? 'place',
          categoryId: category.id,
          location: { lng: input.lng ?? -76.5, lat: 3.4 },
          status: input.status ?? 'published',
          publishedAt: input.status === 'draft' ? null : published,
          travelMinutes: input.kind === 'getaway' ? 90 : null,
        })
        .returning({ id: places.id });
      if (!row) throw new Error('place not created');
      for (const locale of input.locales ?? ['es', 'en']) {
        await tx.insert(placeTranslations).values({
          tenantId,
          placeId: row.id,
          locale,
          name: `${input.slug} ${locale}`,
          summary: `Summary ${locale}`,
        });
      }
      return row.id;
    };

    for (let i = 0; i < BULK_PLACES; i += 1) {
      await addPlace({ slug: `bulk-${String(i).padStart(2, '0')}`, lng: -76.5 + i / 1000 });
    }
    await addPlace({ slug: 'only-spanish', locales: ['es'] });
    await addPlace({ slug: 'still-draft', status: 'draft' });
    await addPlace({ slug: 'getaway-one', kind: 'getaway' });
    const stopId = await addPlace({ slug: 'bakery-stop', kind: 'stop' });

    const [photo] = await tx
      .insert(media)
      .values({
        tenantId,
        publicId: 'test/read-city',
        width: 800,
        format: 'jpg',
        bytes: 1_000,
        height: 600,
        kind: 'photo',
        credit: 'Prueba',
        license: 'own',
        altEs: 'Foto',
        altEn: 'Photo',
      })
      .returning({ id: media.id });
    if (!photo) throw new Error('media not created');
    const [first] = await tx
      .select({ id: places.id })
      .from(places)
      .where(eq(places.slug, 'bulk-00'));
    const [second] = await tx
      .select({ id: places.id })
      .from(places)
      .where(eq(places.slug, 'bulk-01'));
    if (!first || !second) throw new Error('bulk places missing');
    await tx
      .insert(placeMedia)
      .values({ tenantId, placeId: first.id, mediaId: photo.id, isCover: true });

    const addRoute = async (slug: string, status: 'draft' | 'published') => {
      const [route] = await tx
        .insert(routes)
        .values({
          tenantId,
          slug,
          mode: 'walk',
          durationMinutes: 120,
          distanceKm: '3.50',
          coverMediaId: photo.id,
          status,
          publishedAt: status === 'published' ? published : null,
        })
        .returning({ id: routes.id });
      if (!route) throw new Error('route not created');
      await tx.insert(routeTranslations).values([
        { tenantId, routeId: route.id, locale: 'es', name: `${slug} es`, summary: 'Resumen' },
        { tenantId, routeId: route.id, locale: 'en', name: `${slug} en`, summary: 'Summary' },
      ]);
      return route.id;
    };
    const routeId = await addRoute('city-walk', 'published');
    await addRoute('hidden-walk', 'draft');
    const stops = [
      { placeId: second.id, position: 2 },
      { placeId: first.id, position: 1 },
      { placeId: stopId, position: 3 },
    ];
    for (const stop of stops) {
      const [row] = await tx
        .insert(routeStops)
        .values({ tenantId, routeId, ...stop })
        .returning({ id: routeStops.id });
      if (!row) throw new Error('stop not created');
      await tx.insert(routeStopTranslations).values({
        tenantId,
        stopId: row.id,
        locale: 'es',
        note: `Nota ${String(stop.position)}`,
      });
    }
  });
  return { tenantId };
}
