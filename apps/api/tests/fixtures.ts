import { randomUUID } from 'node:crypto';
import { createDbClient, type DbClient, tenants } from '@andavibe/db';
import { type TenantStatus, VERDE_PACIFICO } from '@andavibe/shared';
import { eq } from 'drizzle-orm';
import { requireTestEnv } from './helpers';

/** Writes test data as the migrator, the way the seed does. Assertions go through the API. */
export function createMigrator(): DbClient {
  return createDbClient(requireTestEnv('API_TEST_MIGRATOR_URL'), { max: 1 });
}

/** A fictitious city with no content. Removed with removeEmptyCity. */
export async function createEmptyCity(
  migrator: DbClient,
  slug: string,
  status: TenantStatus,
): Promise<string> {
  await removeEmptyCity(migrator, slug);
  const id = randomUUID();
  await migrator.db.insert(tenants).values({
    id,
    slug,
    name: slug,
    status,
    defaultLocale: 'es',
    locales: ['es', 'en'],
    timezone: 'America/Bogota',
    center: { lng: -76.5, lat: 3.4 },
    defaultZoom: 12,
    theme: VERDE_PACIFICO,
  });
  return id;
}

export async function removeEmptyCity(migrator: DbClient, slug: string): Promise<void> {
  await migrator.db.delete(tenants).where(eq(tenants.slug, slug));
}
