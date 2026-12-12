import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { VERDE_PACIFICO } from '@andavibe/shared';
import type { DbClient } from '../src/client';
import {
  auditLog,
  categories,
  favorites,
  interactionsDaily,
  media,
  memberships,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeStops,
  routeStopTranslations,
  routeTranslations,
  tenants,
  users,
  visits,
  zones,
  zoneTranslations,
} from '../src/schema';
import { deleteTenant } from './helpers';

export interface TestCity {
  tenantId: string;
  userId: string;
  zoneId: string;
  placeId: string;
  mediaId: string;
  routeId: string;
}

/** Fictitious cities for isolation tests. They never share a slug with a real city. */
export const CITY_A = 'test-city-a';
export const CITY_B = 'test-city-b';

const emailFor = (slug: string) => `${slug}@andavibe.test`;

/** Creates a city with at least one row in every city table. Runs as the migrator. */
export async function createTestCity(migrator: DbClient, slug: string): Promise<TestCity> {
  await deleteTestCity(migrator, slug);
  const tenantId = randomUUID();

  return migrator.withTenant({ tenantId }, async (tx) => {
    await tx.insert(tenants).values({
      id: tenantId,
      slug,
      name: slug,
      status: 'active',
      defaultLocale: 'es',
      locales: ['es', 'en'],
      timezone: 'America/Bogota',
      center: { lng: -76.5, lat: 3.4 },
      defaultZoom: 12,
      theme: VERDE_PACIFICO,
    });
    const [user] = await tx
      .insert(users)
      .values({ email: emailFor(slug), name: slug })
      .returning({ id: users.id });
    await tx.insert(categories).values({ kind: 'place', slug: 'viewpoint' }).onConflictDoNothing();
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.kind, 'place'), eq(categories.slug, 'viewpoint')));
    if (!user || !category) throw new Error('Test city base rows missing');

    const [zone] = await tx
      .insert(zones)
      .values({ tenantId, slug: 'zone' })
      .returning({ id: zones.id });
    if (!zone) throw new Error('Test zone missing');
    await tx
      .insert(zoneTranslations)
      .values({ tenantId, zoneId: zone.id, locale: 'es', name: 'Zona' });

    const [place] = await tx
      .insert(places)
      .values({
        tenantId,
        slug: 'place',
        categoryId: category.id,
        zoneId: zone.id,
        location: { lng: -76.5, lat: 3.4 },
      })
      .returning({ id: places.id });
    if (!place) throw new Error('Test place missing');
    await tx
      .insert(placeTranslations)
      .values({ tenantId, placeId: place.id, locale: 'es', name: 'Lugar' });

    const [photo] = await tx
      .insert(media)
      .values({
        tenantId,
        publicId: `test/${slug}`,
        width: 10,
        format: 'jpg',
        bytes: 1_000,
        height: 10,
        kind: 'photo',
        credit: 'Prueba',
        license: 'own',
      })
      .returning({ id: media.id });
    if (!photo) throw new Error('Test media missing');
    await tx
      .insert(placeMedia)
      .values({ tenantId, placeId: place.id, mediaId: photo.id, isCover: true });

    const [route] = await tx
      .insert(routes)
      .values({ tenantId, slug: 'route', mode: 'walk', coverMediaId: photo.id })
      .returning({ id: routes.id });
    if (!route) throw new Error('Test route missing');
    await tx
      .insert(routeTranslations)
      .values({ tenantId, routeId: route.id, locale: 'es', name: 'Ruta' });
    const [stop] = await tx
      .insert(routeStops)
      .values({ tenantId, routeId: route.id, placeId: place.id, position: 1 })
      .returning({ id: routeStops.id });
    if (!stop) throw new Error('Test stop missing');
    await tx
      .insert(routeStopTranslations)
      .values({ tenantId, stopId: stop.id, locale: 'es', note: 'Nota' });

    await tx.insert(memberships).values({ tenantId, userId: user.id, role: 'editor' });
    // Favorites and visits are the user's own (own_rows): they are written as that user.
    await tx.execute(sql`select set_config('app.user_id', ${user.id}, true)`);
    await tx
      .insert(favorites)
      .values({ tenantId, userId: user.id, targetType: 'place', targetId: place.id });
    await tx.insert(visits).values({ tenantId, userId: user.id, placeId: place.id });
    await tx.insert(interactionsDaily).values({
      tenantId,
      day: '2026-12-01',
      targetType: 'place',
      targetId: place.id,
      kind: 'view',
      count: 3,
    });
    await tx.insert(auditLog).values({
      tenantId,
      actorId: user.id,
      action: 'create',
      entityType: 'place',
      entityId: place.id,
    });

    return {
      tenantId,
      userId: user.id,
      zoneId: zone.id,
      placeId: place.id,
      mediaId: photo.id,
      routeId: route.id,
    };
  });
}

export async function deleteTestCity(migrator: DbClient, slug: string): Promise<void> {
  await deleteTenant(migrator, slug);
  await migrator.db.delete(users).where(inArray(users.email, [emailFor(slug)]));
}
