import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createDbClient, type Tx } from '../src/client';
import { requireEnv } from '../src/env';

// One connection, so every query reuses the session that withTenant touched.
const client = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });

async function readSettings(runner: Pick<Tx, 'execute'>) {
  const result = await runner.execute<{ tenant_id: string | null; user_id: string | null }>(
    sql`select current_setting('app.tenant_id', true) as tenant_id,
               current_setting('app.user_id', true) as user_id`,
  );
  return result.rows[0];
}

afterAll(async () => {
  await client.close();
});

describe('withTenant', () => {
  it('sets the city and the user inside the transaction', async () => {
    const tenantId = randomUUID();
    const userId = randomUUID();

    const settings = await client.withTenant({ tenantId, userId }, readSettings);

    expect(settings).toEqual({ tenant_id: tenantId, user_id: userId });
  });

  it('leaves the user empty when there is none', async () => {
    const settings = await client.withTenant({ tenantId: randomUUID() }, readSettings);

    expect(settings?.user_id).toBe('');
  });

  it('does not leak the settings to the next use of the connection', async () => {
    await client.withTenant({ tenantId: randomUUID(), userId: randomUUID() }, async () => {});

    const settings = await readSettings(client.db);

    expect(settings?.tenant_id || null).toBeNull();
    expect(settings?.user_id || null).toBeNull();
  });

  it('rethrows a failure and leaves the connection usable', async () => {
    const failure = new Error('boom');

    await expect(
      client.withTenant({ tenantId: randomUUID() }, () => Promise.reject(failure)),
    ).rejects.toBe(failure);
    expect(await readSettings(client.db)).toBeDefined();
  });
});

describe('client options', () => {
  it('answers ping', async () => {
    await expect(client.ping()).resolves.toBeUndefined();
  });

  it('cancels a statement that exceeds the timeout', async () => {
    const limited = createDbClient(requireEnv('DATABASE_TEST_URL'), {
      max: 1,
      statementTimeoutMs: 50,
    });
    try {
      await expect(limited.db.execute(sql`select pg_sleep(1)`)).rejects.toThrow();
    } finally {
      await limited.close();
    }
  });
});
