import { adminAuditLog, auditLog, type DbClient } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../../tests/content';
import { createEmptyCity, createMigrator, createUser, removeUser } from '../../tests/fixtures';
import { closeDeps, createTestDeps } from '../../tests/helpers';
import type { AppDeps } from '../app';
import { auditActorOf, recordAudit, recordPlatformAudit } from './audit';

const CITY_A = 'test-audit-a';
const CITY_B = 'test-audit-b';
const EMAIL = 'audit-actor@andavibe.test';

let deps: AppDeps;
let migrator: DbClient;
let cityA: string;
let cityB: string;
let userId: string;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await removeCityWithContent(migrator, CITY_A);
  await removeCityWithContent(migrator, CITY_B);
  cityA = await createEmptyCity(migrator, CITY_A, 'active');
  cityB = await createEmptyCity(migrator, CITY_B, 'active');
  userId = await createUser(migrator, { email: EMAIL });
});

afterAll(async () => {
  await removeCityWithContent(migrator, CITY_A);
  await removeCityWithContent(migrator, CITY_B);
  await migrator.db.delete(adminAuditLog).where(eq(adminAuditLog.actorId, userId));
  await removeUser(migrator, EMAIL);
  await migrator.close();
  await closeDeps(deps);
});

const ENTRY = {
  action: 'place.create',
  entityType: 'place',
  entityId: '00000000-0000-4000-8000-000000000001',
  changes: { name: 'Mirador' },
};

describe('recordAudit', () => {
  it('saves author, action, changes, IP and date, visible only in its city', async () => {
    const before = new Date();
    await deps.db.withTenant({ tenantId: cityA, userId }, (tx) =>
      recordAudit(tx, cityA, { userId, ip: '203.0.113.7' }, ENTRY),
    );

    const inA = await deps.db.withTenant({ tenantId: cityA }, (tx) => tx.select().from(auditLog));
    const inB = await deps.db.withTenant({ tenantId: cityB }, (tx) => tx.select().from(auditLog));
    expect(inA).toMatchObject([
      {
        tenantId: cityA,
        actorId: userId,
        action: 'place.create',
        entityType: 'place',
        entityId: ENTRY.entityId,
        changes: { name: 'Mirador' },
        ip: '203.0.113.7',
      },
    ]);
    expect(inA[0]?.createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
    expect(inB).toEqual([]);
  });

  it('is saved or dropped together with the change it belongs to', async () => {
    await expect(
      deps.db.withTenant({ tenantId: cityB, userId }, async (tx) => {
        await recordAudit(tx, cityB, { userId, ip: null }, ENTRY);
        throw new Error('the change itself failed');
      }),
    ).rejects.toThrow('the change itself failed');

    const inB = await deps.db.withTenant({ tenantId: cityB }, (tx) => tx.select().from(auditLog));
    expect(inB).toEqual([]);
  });

  it('cannot write into another city than the one the transaction is scoped to', async () => {
    await expect(
      deps.db.withTenant({ tenantId: cityA, userId }, (tx) =>
        recordAudit(tx, cityB, { userId, ip: null }, ENTRY),
      ),
    ).rejects.toThrow();
  });
});

describe('recordPlatformAudit', () => {
  it('writes the global audit log, which the API can only append to', async () => {
    await recordPlatformAudit(
      deps.db.db,
      { userId, ip: null },
      {
        action: 'tenant.create',
        entityType: 'tenant',
        entityId: cityA,
      },
    );

    const rows = await migrator.db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.actorId, userId));
    expect(rows).toMatchObject([{ action: 'tenant.create', entityId: cityA, changes: null }]);
  });
});

describe('auditActorOf', () => {
  it('takes the actor from the session, never from the request body', () => {
    const req = { ip: '198.51.100.4', body: { actorId: 'someone-else' } } as unknown as Request;
    const res = {
      locals: { session: { id: 's', mfaVerified: true, user: { id: userId } } },
    } as unknown as Response;

    expect(auditActorOf(req, res)).toEqual({ userId, ip: '198.51.100.4' });
    expect(() => auditActorOf(req, { locals: {} } as unknown as Response)).toThrow();
  });
});
