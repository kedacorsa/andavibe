import { authTokens, type Database, users } from '@andavibe/db';
import type { AuthTokenKind } from '@andavibe/shared';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';

// users and auth_tokens are global tables: no city scope.

export async function findUserByEmail(db: Database, email: string) {
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      locale: users.locale,
      passwordHash: users.passwordHash,
      status: users.status,
      isSuperadmin: users.isSuperadmin,
    })
    .from(users)
    .where(eq(users.email, email));
  return row ?? null;
}

/** Replaces any unused token of the same kind, so only the latest link works. */
export async function replaceAuthToken(
  db: Database,
  input: { userId: string; kind: AuthTokenKind; tokenHash: string; expiresAt: Date },
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(authTokens)
      .where(
        and(
          eq(authTokens.userId, input.userId),
          eq(authTokens.kind, input.kind),
          isNull(authTokens.usedAt),
        ),
      );
    await tx.insert(authTokens).values(input);
  });
}

/** Why a token did not work: unknown, already used or expired (D-059). */
export async function tokenProblem(
  db: Database,
  tokenHash: string,
  kind: AuthTokenKind,
): Promise<'invalid_token' | 'token_used' | 'token_expired'> {
  const [row] = await db
    .select({ usedAt: authTokens.usedAt, expiresAt: authTokens.expiresAt })
    .from(authTokens)
    .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.kind, kind)));
  if (!row) return 'invalid_token';
  return row.usedAt ? 'token_used' : 'token_expired';
}

/**
 * Marks a valid token as used and returns its user, in one statement: two requests with
 * the same token can never both succeed.
 */
export async function consumeAuthToken(
  db: Database,
  tokenHash: string,
  kind: AuthTokenKind,
): Promise<string | null> {
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: sql`now()` })
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.kind, kind),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, sql`now()`),
      ),
    )
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}

export async function setPasswordHash(
  db: Database,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}

/** Completes an invited account: its name, its first password and a verified email (D-054). */
export async function completeInvitedAccount(
  db: Database,
  userId: string,
  values: { name: string; passwordHash: string },
): Promise<void> {
  await db
    .update(users)
    .set({ ...values, emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
    .where(eq(users.id, userId));
}

export async function markEmailVerified(db: Database, userId: string): Promise<void> {
  await db
    .update(users)
    .set({ emailVerifiedAt: sql`now()` })
    .where(eq(users.id, userId));
}

/** What two-factor needs to know about an account. */
export async function findMfaState(db: Database, userId: string) {
  const [row] = await db
    .select({
      email: users.email,
      totpSecretEnc: users.totpSecretEnc,
      totpEnabledAt: users.totpEnabledAt,
      totpLastStep: users.totpLastStep,
    })
    .from(users)
    .where(eq(users.id, userId));
  return row ?? null;
}

/** Stores a new, unconfirmed secret. Only for accounts without two-factor active. */
export async function saveTotpSecret(db: Database, userId: string, box: string): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({ totpSecretEnc: box, totpEnabledAt: null, totpLastStep: null })
    .where(and(eq(users.id, userId), isNull(users.totpEnabledAt)))
    .returning({ id: users.id });
  return rows.length === 1;
}

/**
 * Records an accepted step and turns two-factor on, in one statement: two requests with
 * the same code can never both succeed.
 */
export async function acceptTotpStep(db: Database, userId: string, step: number): Promise<boolean> {
  const rows = await db
    .update(users)
    .set({ totpLastStep: step, totpEnabledAt: sql`coalesce(${users.totpEnabledAt}, now())` })
    .where(and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
    .returning({ id: users.id });
  return rows.length === 1;
}
