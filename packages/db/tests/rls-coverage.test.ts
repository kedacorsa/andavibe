import { sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { DELETABLE_CITY_TABLES, listCityTables } from './helpers';

// Fails as soon as a migration adds a city table without its protection (control 4).
const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });

afterAll(async () => {
  await app.close();
});

type TableSecurity = {
  table_name: string;
  rls: boolean;
  forced: boolean;
  isolation_policy: boolean;
};

async function citySecurity(): Promise<TableSecurity[]> {
  const result = await app.db.execute<TableSecurity>(sql`
    SELECT c.relname AS table_name,
           c.relrowsecurity AS rls,
           c.relforcerowsecurity AS forced,
           EXISTS (
             SELECT 1 FROM pg_policy p
             WHERE p.polrelid = c.oid
               AND p.polname = 'tenant_isolation'
               AND p.polcmd = '*'
               AND pg_get_expr(p.polqual, p.polrelid) LIKE '%current_setting(''app.tenant_id''%'
               AND pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%current_setting(''app.tenant_id''%'
           ) AS isolation_policy
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ORDER BY c.relname`);
  return result.rows;
}

describe('RLS coverage', () => {
  it('forces RLS on every table with a tenant_id column', async () => {
    const unprotected = (await citySecurity()).filter((t) => !t.rls || !t.forced);

    expect(unprotected.map((t) => t.table_name)).toEqual([]);
  });

  it('gives every city table the tenant_isolation policy for reads and writes', async () => {
    const missing = (await citySecurity()).filter((t) => !t.isolation_policy);

    expect(missing.map((t) => t.table_name)).toEqual([]);
  });

  it('keeps the test cleanup list in sync with the city tables', async () => {
    expect([...DELETABLE_CITY_TABLES].sort()).toEqual(await listCityTables(app));
  });
});
