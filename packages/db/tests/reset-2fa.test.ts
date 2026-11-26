import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { resetTwoFactor } from '../src/reset-2fa';
import { adminAuditLog, sessions, users } from '../src/schema';

const EMAIL = 'reset-2fa@andavibe.test';

describe('resetTwoFactor', () => {
  const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
  let userId: string;

  beforeEach(async () => {
    await migrator.db.delete(users).where(eq(users.email, EMAIL));
    const [user] = await migrator.db
      .insert(users)
      .values({
        email: EMAIL,
        name: 'Reset test',
        totpSecretEnc: 'v1.a.b.c',
        totpEnabledAt: new Date(),
        totpLastStep: 42,
      })
      .returning({ id: users.id });
    userId = user?.id ?? '';
    await migrator.db.insert(sessions).values({
      userId,
      tokenHash: `reset-2fa-${userId}`,
      expiresAt: new Date(Date.now() + 60_000),
    });
  });

  afterAll(async () => {
    await migrator.db.delete(adminAuditLog).where(eq(adminAuditLog.entityId, userId));
    await migrator.db.delete(users).where(eq(users.email, EMAIL));
    await migrator.close();
  });

  it('clears the secret, closes the sessions and writes the global audit log', async () => {
    expect(await resetTwoFactor(migrator, ` ${EMAIL.toUpperCase()} `)).toBe(userId);

    const [user] = await migrator.db.select().from(users).where(eq(users.id, userId));
    expect(user).toMatchObject({ totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null });
    expect(await migrator.db.select().from(sessions).where(eq(sessions.userId, userId))).toEqual(
      [],
    );
    const audit = await migrator.db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.entityId, userId));
    expect(audit).toMatchObject([{ actorId: null, action: 'user.reset_2fa', entityType: 'user' }]);
  });

  it('fails without touching anything when the account does not exist', async () => {
    await expect(resetTwoFactor(migrator, 'nobody@andavibe.test')).rejects.toThrow(
      'No hay una cuenta con ese correo.',
    );
    const [user] = await migrator.db.select().from(users).where(eq(users.id, userId));
    expect(user?.totpLastStep).toBe(42);
  });
});
