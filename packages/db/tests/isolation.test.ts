import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import {
  favorites,
  memberships,
  placeMedia,
  placeTranslations,
  users,
  visits,
  zones,
} from '../src/schema';
import { CITY_A, CITY_B, createTestCity, deleteTestCity, type TestCity } from './fixtures';
import { expectPgError, listCityTables } from './helpers';

// Required isolation tests (docs/02-modelo-de-datos.md). Data is created as the migrator;
// every assertion runs as andavibe_app, the role the API uses.
const RLS_VIOLATION = '42501';
const FOREIGN_KEY_VIOLATION = '23503';

const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });

let cityA: TestCity;
let cityB: TestCity;
let cityTables: string[];

beforeAll(async () => {
  cityA = await createTestCity(migrator, CITY_A);
  cityB = await createTestCity(migrator, CITY_B);
  // City A's user is also a member of B, so any policy that follows the user would leak B rows.
  await migrator.withTenant({ tenantId: cityB.tenantId }, (tx) =>
    tx
      .insert(memberships)
      .values({ tenantId: cityB.tenantId, userId: cityA.userId, role: 'editor' }),
  );
  cityTables = await listCityTables(app);
});

afterAll(async () => {
  await deleteTestCity(migrator, CITY_A);
  await deleteTestCity(migrator, CITY_B);
  await Promise.all([migrator.close(), app.close()]);
});

async function countRows(table: string, tenantId?: string) {
  const query = sql`SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE tenant_id = ${cityA.tenantId})::int AS a,
      count(*) FILTER (WHERE tenant_id = ${cityB.tenantId})::int AS b
    FROM ${sql.identifier(table)}`;
  // City A's user owns the fixture favorites and visits, which only their owner sees.
  const result = tenantId
    ? await app.withTenant({ tenantId, userId: cityA.userId }, (tx) => tx.execute<RowCounts>(query))
    : await app.db.execute<RowCounts>(query);
  const [row] = result.rows;
  if (!row) throw new Error(`No count for ${table}`);
  return row;
}

type RowCounts = {
  total: number;
  a: number;
  b: number;
};

describe('isolation between cities', () => {
  it('finds every city table in the catalog', () => {
    expect(cityTables.length).toBeGreaterThanOrEqual(12);
  });

  it('returns zero rows from every city table when no city is set', async () => {
    for (const table of cityTables) {
      expect({ table, ...(await countRows(table)) }).toEqual({ table, total: 0, a: 0, b: 0 });
    }
  });

  it('shows only city A rows, in every city table, when city A is set', async () => {
    for (const table of cityTables) {
      const counts = await countRows(table, cityA.tenantId);

      // The fixture fills every city table, so an empty count means it needs a new row.
      expect(counts.a, `${table} has no fixture row for city A`).toBeGreaterThan(0);
      expect({ table, ...counts }).toEqual({ table, total: counts.a, a: counts.a, b: 0 });
    }
  });

  it('rejects inserting a row with city B id while city A is set', async () => {
    await expectPgError(
      app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
        tx.insert(zones).values({ tenantId: cityB.tenantId, slug: 'intruder' }),
      ),
      RLS_VIOLATION,
    );
    await expectPgError(
      app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
        tx
          .insert(memberships)
          .values({ tenantId: cityB.tenantId, userId: cityA.userId, role: 'admin' }),
      ),
      RLS_VIOLATION,
    );
  });

  it('rejects moving a city A row to city B', async () => {
    await expectPgError(
      app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
        tx
          .update(placeMedia)
          .set({ tenantId: cityB.tenantId })
          .where(eq(placeMedia.placeId, cityA.placeId)),
      ),
      RLS_VIOLATION,
    );
  });

  it('cannot update or delete city B rows while city A is set', async () => {
    const updated = await app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
      tx.update(zones).set({ slug: 'renamed' }).where(eq(zones.id, cityB.zoneId)).returning(),
    );
    const deleted = await app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
      tx.delete(zones).where(eq(zones.id, cityB.zoneId)).returning(),
    );

    expect(updated).toHaveLength(0);
    expect(deleted).toHaveLength(0);
  });

  it('rejects a foreign key that points to another city', async () => {
    await expectPgError(
      app.withTenant({ tenantId: cityA.tenantId }, (tx) =>
        tx.insert(placeTranslations).values({
          tenantId: cityA.tenantId,
          placeId: cityB.placeId,
          locale: 'en',
          name: 'Cross-city',
        }),
      ),
      FOREIGN_KEY_VIOLATION,
    );
  });

  it('lets a user list only their own memberships when no city is set (D-015)', async () => {
    const rows = await app.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.user_id', ${cityA.userId}, true)`);
      return tx
        .select({ tenantId: memberships.tenantId, userId: memberships.userId })
        .from(memberships);
    });

    expect(rows).toEqual(
      expect.arrayContaining([
        { tenantId: cityA.tenantId, userId: cityA.userId },
        { tenantId: cityB.tenantId, userId: cityA.userId },
      ]),
    );
    expect(rows).toHaveLength(2);
  });

  it('keeps own_memberships read only', async () => {
    const result = await app.db.execute<{ polcmd: string }>(sql`
      SELECT polcmd FROM pg_policy
      WHERE polrelid = 'memberships'::regclass AND polname = 'own_memberships'`);

    // 'r' is SELECT: no user can create or change a membership through this policy.
    expect(result.rows).toEqual([{ polcmd: 'r' }]);
  });

  it('returns zero memberships when neither a city nor a user is set', async () => {
    const rows = await app.db.select().from(memberships);

    expect(rows).toHaveLength(0);
  });

  it('hides the own membership of the user in city B while city A is set', async () => {
    const rows = await app.withTenant({ tenantId: cityA.tenantId, userId: cityA.userId }, (tx) =>
      tx.select({ tenantId: memberships.tenantId }).from(memberships),
    );

    expect(rows).toEqual([{ tenantId: cityA.tenantId }]);
  });

  it('does not let the own-memberships policy write anything', async () => {
    await expectPgError(
      app.db.transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.user_id', ${cityA.userId}, true)`);
        await tx
          .insert(memberships)
          .values({ tenantId: cityB.tenantId, userId: cityA.userId, role: 'admin' });
      }),
      RLS_VIOLATION,
    );
  });
});

describe('extra permissive policies', () => {
  // Any permissive policy besides tenant_isolation must require the city or apply only without
  // one (docs/02-modelo-de-datos.md). Restrictive ones, such as own_rows, only narrow.
  async function tablesWithExtraPolicies(): Promise<{ table: string; hasUserId: boolean }[]> {
    const result = await app.db.execute<{ table_name: string; has_user_id: boolean }>(sql`
      SELECT DISTINCT c.relname AS table_name,
             EXISTS (SELECT 1 FROM pg_attribute u
                     WHERE u.attrelid = c.oid AND u.attname = 'user_id' AND NOT u.attisdropped) AS has_user_id
      FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
      WHERE n.nspname = 'public' AND p.polname <> 'tenant_isolation' AND p.polpermissive
      ORDER BY 1`);
    return result.rows.map((row) => ({ table: row.table_name, hasUserId: row.has_user_id }));
  }

  it('finds the known extra policy', async () => {
    expect((await tablesWithExtraPolicies()).map((t) => t.table)).toContain('memberships');
  });

  it('never shows city B rows while city A is set, even to a user with rows in B', async () => {
    for (const { table, hasUserId } of await tablesWithExtraPolicies()) {
      const owned = hasUserId ? sql` WHERE user_id = ${cityA.userId}` : sql``;
      const inB = await migrator.withTenant({ tenantId: cityB.tenantId }, (tx) =>
        tx.execute<{ total: number }>(
          sql`SELECT count(*)::int AS total FROM ${sql.identifier(table)}${owned}`,
        ),
      );
      // The fixture must give the user rows in B, or this check would pass for nothing.
      expect(inB.rows[0]?.total, `${table} needs a fixture row in city B`).toBeGreaterThan(0);

      const seenFromA = await app.withTenant(
        { tenantId: cityA.tenantId, userId: cityA.userId },
        (tx) =>
          tx.execute<{ total: number }>(
            sql`SELECT count(*)::int AS total FROM ${sql.identifier(table)}
                WHERE tenant_id = ${cityB.tenantId}`,
          ),
      );
      expect({ table, rowsOfB: seenFromA.rows[0]?.total }).toEqual({ table, rowsOfB: 0 });
    }
  });
});

describe('user_tenants()', () => {
  type CityRole = { slug: string; role: string };
  const call = (userId: string) =>
    sql`SELECT slug, role FROM user_tenants(${userId}::uuid) ORDER BY slug`;

  it('lists every city of the signed-in user with withUser, and no one else', async () => {
    const own = await app.withUser(cityA.userId, (tx) => tx.execute<CityRole>(call(cityA.userId)));
    const other = await app.withUser(cityA.userId, (tx) =>
      tx.execute<CityRole>(call(cityB.userId)),
    );

    expect(own.rows).toEqual([
      { slug: CITY_A, role: 'editor' },
      { slug: CITY_B, role: 'editor' },
    ]);
    expect(other.rows).toEqual([]);
  });

  it('returns nothing without a user', async () => {
    const rows = await app.db.execute<CityRole>(call(cityA.userId));

    expect(rows.rows).toEqual([]);
  });
});

describe('own rows: favorites and visits (D-080)', () => {
  const asUser = <T>(userId: string, fn: Parameters<typeof app.withTenant<T>>[1]) =>
    app.withTenant({ tenantId: cityA.tenantId, userId }, fn);

  it('are restrictive, so they only narrow what tenant_isolation shows', async () => {
    const result = await app.db.execute<{ table_name: string; permissive: boolean }>(sql`
      SELECT c.relname AS table_name, p.polpermissive AS permissive
      FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
      WHERE p.polname = 'own_rows' ORDER BY 1`);
    expect(result.rows).toEqual([
      { table_name: 'favorites', permissive: false },
      { table_name: 'visits', permissive: false },
    ]);
  });

  it('shows nothing to another user of the same city, nor without a user', async () => {
    for (const userId of [cityB.userId, '']) {
      for (const table of [favorites, visits]) {
        const rows = await app.withTenant({ tenantId: cityA.tenantId, userId }, (tx) =>
          tx.select().from(table),
        );
        expect(rows).toHaveLength(0);
      }
    }
  });

  it('lets another user neither change nor delete those rows', async () => {
    const deleted = await asUser(cityB.userId, (tx) =>
      tx.delete(favorites).where(eq(favorites.userId, cityA.userId)).returning(),
    );
    const removed = await asUser(cityB.userId, (tx) =>
      tx.delete(visits).where(eq(visits.userId, cityA.userId)).returning(),
    );
    expect(deleted).toHaveLength(0);
    expect(removed).toHaveLength(0);
    const stillThere = await asUser(cityA.userId, (tx) => tx.select().from(favorites));
    expect(stillThere).toHaveLength(1);
  });

  it('rejects writing a row in the name of another user', async () => {
    await expectPgError(
      asUser(cityB.userId, (tx) =>
        tx.insert(favorites).values({
          tenantId: cityA.tenantId,
          userId: cityA.userId,
          targetType: 'route',
          targetId: cityA.routeId,
        }),
      ),
      RLS_VIOLATION,
    );
    await expectPgError(
      asUser(cityA.userId, (tx) =>
        tx
          .update(favorites)
          .set({ userId: cityB.userId })
          .where(eq(favorites.userId, cityA.userId)),
      ),
      '42501',
    );
  });

  it('go away with their user, through the cascade (D-079)', async () => {
    const temp = await createTestCity(migrator, 'test-city-own-rows');
    await migrator.db.delete(users).where(eq(users.id, temp.userId));
    const left = await migrator.withTenant(
      { tenantId: temp.tenantId, userId: temp.userId },
      async (tx) => ({
        favorites: (await tx.select().from(favorites)).length,
        visits: (await tx.select().from(visits)).length,
      }),
    );
    expect(left).toEqual({ favorites: 0, visits: 0 });
    await deleteTestCity(migrator, 'test-city-own-rows');
  });
});
