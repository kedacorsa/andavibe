import { randomUUID } from 'node:crypto';
import { createDbClient, type DbClient, memberships, tenants, users } from '@andavibe/db';
import { type TenantStatus, VERDE_PACIFICO } from '@andavibe/shared';
import { eq } from 'drizzle-orm';
import { hashPassword } from '../src/lib/password';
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

/** A global user, written as the migrator. Removed with removeUser (sessions cascade). */
export async function createUser(
  migrator: DbClient,
  input: {
    email: string;
    status?: 'active' | 'disabled';
    isSuperadmin?: boolean;
    password?: string;
    locale?: 'es' | 'en';
  },
): Promise<string> {
  await removeUser(migrator, input.email);
  const [row] = await migrator.db
    .insert(users)
    .values({
      email: input.email,
      name: 'Test user',
      status: input.status ?? 'active',
      isSuperadmin: input.isSuperadmin ?? false,
      passwordHash: input.password ? await hashPassword(input.password) : null,
      locale: input.locale ?? 'es',
    })
    .returning({ id: users.id });
  if (!row) throw new Error('User not created');
  return row.id;
}

export async function removeUser(migrator: DbClient, email: string): Promise<void> {
  await migrator.db.delete(users).where(eq(users.email, email));
}

export async function tenantIdOf(migrator: DbClient, slug: string): Promise<string> {
  const [row] = await migrator.db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, slug));
  if (!row) throw new Error(`Tenant ${slug} missing`);
  return row.id;
}

/** Gives a user a role in a city, inside that city's RLS scope. */
export async function addMembership(
  migrator: DbClient,
  tenantId: string,
  userId: string,
  role: 'admin' | 'editor' | 'business' | 'guide',
): Promise<void> {
  await migrator.withTenant({ tenantId }, (tx) =>
    tx.insert(memberships).values({ tenantId, userId, role }),
  );
}
