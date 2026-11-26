import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { expectPgError } from './helpers';

// Control 3: the API role has minimal permissions and is not the migrator.
const PERMISSION_DENIED = '42501';
const MUST_BE_OWNER = '42501';

const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });

afterAll(async () => {
  await app.close();
});

describe('andavibe_app', () => {
  it('connects as andavibe_app, not as the migrator', async () => {
    const result = await app.db.execute<{ role: string }>(sql`SELECT current_user AS role`);

    expect(result.rows[0]?.role).toBe('andavibe_app');
  });

  it('cannot create tables or schemas', async () => {
    await expectPgError(app.db.execute(sql`CREATE TABLE intruder (id int)`), PERMISSION_DENIED);
    await expectPgError(app.db.execute(sql`CREATE SCHEMA intruder`), PERMISSION_DENIED);
  });

  it('owns no table, so it cannot alter or unprotect any', async () => {
    const owned = await app.db.execute<{ total: number }>(sql`
      SELECT count(*)::int AS total FROM pg_class WHERE relowner = 'andavibe_app'::regrole`);

    expect(owned.rows[0]?.total).toBe(0);
    await expectPgError(
      app.db.execute(sql`ALTER TABLE places DISABLE ROW LEVEL SECURITY`),
      MUST_BE_OWNER,
    );
    await expectPgError(app.db.execute(sql`DROP TABLE places`), MUST_BE_OWNER);
  });

  it('cannot become the migrator', async () => {
    await expectPgError(app.db.execute(sql`SET ROLE andavibe_migrator`), PERMISSION_DENIED);
  });

  it('cannot create cities', async () => {
    await expectPgError(
      app.db.execute(sql`
        INSERT INTO tenants (slug, name, default_locale, locales, timezone, center, default_zoom)
        VALUES ('intruder', 'Intruder', 'es', '{es}', 'UTC', 'SRID=4326;POINT(0 0)', 1)`),
      PERMISSION_DENIED,
    );
  });

  it('can only append to the audit logs', async () => {
    const tenantId = randomUUID();
    await expectPgError(
      app.withTenant({ tenantId }, (tx) => tx.execute(sql`UPDATE audit_log SET action = 'x'`)),
      PERMISSION_DENIED,
    );
    await expectPgError(
      app.withTenant({ tenantId }, (tx) => tx.execute(sql`DELETE FROM audit_log`)),
      PERMISSION_DENIED,
    );
    // The global log is read by GET /v1/admin/audit, but never changed (D-055).
    await expect(app.db.execute(sql`SELECT * FROM admin_audit_log LIMIT 1`)).resolves.toBeDefined();
    await expectPgError(
      app.db.execute(sql`UPDATE admin_audit_log SET action = 'x'`),
      PERMISSION_DENIED,
    );
    await expectPgError(app.db.execute(sql`DELETE FROM admin_audit_log`), PERMISSION_DENIED);
  });
});

describe('database roles', () => {
  it('gives no AndaVibe role superuser or BYPASSRLS', async () => {
    const result = await app.db.execute<{ rolname: string; powerful: boolean }>(sql`
      SELECT rolname, (rolsuper OR rolbypassrls) AS powerful
      FROM pg_roles WHERE rolname LIKE 'andavibe%' ORDER BY rolname`);

    expect(result.rows).toEqual([
      { rolname: 'andavibe_app', powerful: false },
      { rolname: 'andavibe_migrator', powerful: false },
    ]);
  });
});
