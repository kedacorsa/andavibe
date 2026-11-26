import { authTokens, memberships, sessions, type Tx, users } from '@andavibe/db';
import { MAX_SHORT_LIST, type TeamRole } from '@andavibe/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';

/**
 * The role of a user in one city, or null if not a member. The tenant filter is explicit:
 * the own_memberships policy also shows the user's rows from other cities (D-015).
 */
export async function findMembershipRole(
  tx: Tx,
  tenantId: string,
  userId: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)));
  return row?.role ?? null;
}

// The team queries below run inside withTenant: RLS scopes memberships to the city.

const memberColumns = {
  id: memberships.id,
  userId: users.id,
  email: users.email,
  name: users.name,
  role: memberships.role,
  pending: sql<boolean>`${users.passwordHash} IS NULL`,
  createdAt: memberships.createdAt,
};

export function listMembers(tx: Tx, tenantId: string) {
  return (
    tx
      .select(memberColumns)
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.tenantId, tenantId))
      .orderBy(asc(users.email))
      // The short-list cap (D-062).
      .limit(MAX_SHORT_LIST)
  );
}

export async function findMember(tx: Tx, tenantId: string, id: string) {
  const [row] = await tx
    .select(memberColumns)
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.id, id)));
  return row ?? null;
}

export async function countAdmins(tx: Tx, tenantId: string): Promise<number> {
  const [row] = await tx
    .select({ total: sql<number>`count(*)::int` })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.role, 'admin')));
  return row?.total ?? 0;
}

export async function findUserForInvite(tx: Tx, email: string) {
  const [row] = await tx
    .select({
      id: users.id,
      name: users.name,
      locale: users.locale,
      hasPassword: sql<boolean>`${users.passwordHash} IS NOT NULL`,
    })
    .from(users)
    .where(eq(users.email, email));
  return row ?? null;
}

/** An account without password: it gets one when the invitation is accepted (D-054). */
export async function insertInvitedUser(tx: Tx, email: string): Promise<string> {
  const [row] = await tx
    .insert(users)
    .values({ email, name: email.split('@')[0] ?? email })
    .returning({ id: users.id });
  if (!row) throw new Error('User was not saved');
  return row.id;
}

export async function insertMembership(
  tx: Tx,
  values: { tenantId: string; userId: string; role: TeamRole },
): Promise<string> {
  const [row] = await tx.insert(memberships).values(values).returning({ id: memberships.id });
  if (!row) throw new Error('Membership was not saved');
  return row.id;
}

export async function updateMembershipRole(tx: Tx, id: string, role: TeamRole): Promise<void> {
  await tx
    .update(memberships)
    .set({ role, updatedAt: sql`now()` })
    .where(eq(memberships.id, id));
}

export async function deleteMembership(tx: Tx, id: string): Promise<void> {
  await tx.delete(memberships).where(eq(memberships.id, id));
}

/** Closes every session of the user, so the new access applies at once (D-029, D-054). */
export async function closeSessions(tx: Tx, userId: string): Promise<void> {
  await tx.delete(sessions).where(eq(sessions.userId, userId));
}

/** Replaces any unused invitation of the user, so only the latest link works. */
export async function replaceInviteToken(
  tx: Tx,
  input: { userId: string; tokenHash: string; expiresAt: Date },
): Promise<void> {
  await tx
    .delete(authTokens)
    .where(
      and(
        eq(authTokens.userId, input.userId),
        eq(authTokens.kind, 'invite'),
        isNull(authTokens.usedAt),
      ),
    );
  await tx.insert(authTokens).values({ ...input, kind: 'invite' });
}
