import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { createDbClient, type DbClient } from './client';
import { requireEnv } from './env';
import { adminAuditLog, sessions, users } from './schema';

/**
 * Turns two-factor off for one account so its owner can set it up again: there are no
 * recovery codes in the pilot (D-037). Runs with the migrator role, closes the account's
 * sessions and leaves a row in the global audit log, all in one transaction.
 */
export async function resetTwoFactor(client: DbClient, email: string): Promise<string> {
  return client.db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null })
      .where(eq(users.email, email.trim().toLowerCase()))
      .returning({ id: users.id });
    if (!user) throw new Error('No hay una cuenta con ese correo.');
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    // No actor: the script runs straight on the database, outside any session.
    await tx.insert(adminAuditLog).values({
      actorId: null,
      action: 'user.reset_2fa',
      entityType: 'user',
      entityId: user.id,
    });
    return user.id;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const email = process.argv[2];
  if (!email) {
    process.stderr.write('Uso: pnpm db:reset-2fa <correo>\n');
    process.exit(1);
  }
  const client = createDbClient(requireEnv('DATABASE_MIGRATOR_URL'), { max: 1 });
  try {
    await resetTwoFactor(client, email);
    process.stdout.write(
      'Doble factor reiniciado. La cuenta lo configura de nuevo en su próximo ingreso.\n',
    );
  } finally {
    await client.close();
  }
}
