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

/** Changes the name or the language of an account. */
export async function updateProfile(
  db: Database,
  userId: string,
  values: { name?: string; locale?: string },
): Promise<void> {
  await db.update(users).set(values).where(eq(users.id, userId));
}

/**
 * Deletes an account, unless it is the superadmin or the only admin of a city (D-079). The
 * check and the delete share one transaction, and the admins of each city are locked, so two
 * admins of the same city deleting themselves at once can never both succeed. The database
 * removes sessions, tokens, Google links, memberships, favorites and visits in cascade.
 */
export type DeleteOutcome =
  | { status: 'deleted' }
  | { status: 'missing' }
  | { status: 'superadmin' }
  | { status: 'last_admin'; cities: string[] };

export async function deleteAccount(db: Database, userId: string): Promise<DeleteOutcome> {
  return db.transaction(async (tx): Promise<DeleteOutcome> => {
    const [user] = await tx
      .select({ isSuperadmin: users.isSuperadmin })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!user) return { status: 'missing' };
    if (user.isSuperadmin) return { status: 'superadmin' };

    // The user's own memberships, as withUser would see them (own_memberships).
    await tx.execute(sql`select set_config('app.tenant_id', '', true)`);
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    const adminOf = await tx.execute<{ tenant_id: string; name: string }>(
      sql`SELECT tenant_id, name FROM user_tenants(${userId}::uuid) WHERE role = 'admin'`,
    );
    // Then each city on its own: inside it only its memberships are visible (tenant_isolation).
    await tx.execute(sql`select set_config('app.user_id', '', true)`);
    const orphaned: string[] = [];
    for (const city of adminOf.rows) {
      await tx.execute(sql`select set_config('app.tenant_id', ${city.tenant_id}, true)`);
      const admins = await tx.execute<{ user_id: string }>(
        sql`SELECT user_id FROM memberships WHERE role = 'admin' FOR UPDATE`,
      );
      if (!admins.rows.some((row) => row.user_id !== userId)) orphaned.push(city.name);
    }
    if (orphaned.length > 0) return { status: 'last_admin', cities: orphaned };

    await tx.execute(sql`select set_config('app.tenant_id', '', true)`);
    await tx.delete(users).where(eq(users.id, userId));
    return { status: 'deleted' };
  });
}
