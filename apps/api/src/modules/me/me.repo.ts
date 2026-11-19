import { type Database, type Tx, users } from '@andavibe/db';
import { eq, sql } from 'drizzle-orm';

export async function findUserProfile(db: Database, userId: string) {
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      locale: users.locale,
      isSuperadmin: users.isSuperadmin,
      emailVerifiedAt: users.emailVerifiedAt,
      totpEnabledAt: users.totpEnabledAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

/** The user's cities and roles. Call inside withUser: RLS limits it to that user (D-015). */
export async function listUserCities(tx: Tx, userId: string) {
  const result = await tx.execute<{ slug: string; name: string; role: string }>(
    sql`SELECT slug, name, role FROM user_tenants(${userId}::uuid)`,
  );
  return result.rows;
}
