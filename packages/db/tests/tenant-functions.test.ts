import { RESERVED_CITY_SLUGS, VERDE_PACIFICO } from '@andavibe/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { tenants } from '../src/schema';
import { deleteTenant, expectPgError } from './helpers';

// D-050: the API writes to tenants only through three SECURITY DEFINER functions.
const PERMISSION_DENIED = '42501';
const INVALID_PARAMETER = '22023';
const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';
const NO_DATA_FOUND = 'P0002';
const SLUG = 'test-city-functions';

const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });

const theme = JSON.stringify(VERDE_PACIFICO);

function createTenant(slug: string, overrides: { locales?: string; defaultLocale?: string } = {}) {
  const locales = overrides.locales ?? '{es,en}';
  const defaultLocale = overrides.defaultLocale ?? 'es';
  return app.db.execute<{ id: string }>(sql`
    SELECT create_tenant(${slug}, 'Ciudad de prueba', 'America/Bogota', ${defaultLocale},
                         ${locales}::text[], -76.5, 3.4, 12::smallint, ${theme}::jsonb) AS id`);
}

async function readTenant(slug: string) {
  const [row] = await app.db.select().from(tenants).where(eq(tenants.slug, slug));
  return row;
}

beforeAll(async () => {
  await deleteTenant(migrator, SLUG);
});

afterAll(async () => {
  await deleteTenant(migrator, SLUG);
  await Promise.all([migrator.close(), app.close()]);
});

describe('andavibe_app on tenants', () => {
  it('cannot insert, update or delete directly', async () => {
    await expectPgError(
      app.db.execute(sql`
        INSERT INTO tenants (slug, name, default_locale, locales, timezone, center, default_zoom, theme)
        VALUES ('intruder', 'Intruder', 'es', '{es}', 'UTC', 'SRID=4326;POINT(0 0)', 1, '{}')`),
      PERMISSION_DENIED,
    );
    await expectPgError(app.db.execute(sql`UPDATE tenants SET name = 'x'`), PERMISSION_DENIED);
    await expectPgError(app.db.execute(sql`DELETE FROM tenants`), PERMISSION_DENIED);
  });
});

describe('tenant write functions', () => {
  it('are SECURITY DEFINER with a fixed search_path, executable only by andavibe_app', async () => {
    const result = await migrator.db.execute<{
      name: string;
      definer: boolean;
      config: string[] | null;
      grantees: string[];
    }>(sql`
      SELECT p.proname AS name,
             p.prosecdef AS definer,
             p.proconfig AS config,
             array(
               SELECT CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END
               FROM aclexplode(p.proacl) a
               WHERE a.privilege_type = 'EXECUTE'
               ORDER BY 1
             ) AS grantees
      FROM pg_proc p
      WHERE p.proname IN ('create_tenant', 'update_tenant', 'update_tenant_settings')
      ORDER BY p.proname`);

    expect(result.rows.map((row) => row.name)).toEqual([
      'create_tenant',
      'update_tenant',
      'update_tenant_settings',
    ]);
    for (const row of result.rows) {
      expect(row.definer).toBe(true);
      expect(row.config).toEqual(['search_path=pg_catalog, public, pg_temp']);
      // The owner keeps EXECUTE; PUBLIC and every other role have none.
      expect(row.grantees).toEqual(['andavibe_app', 'andavibe_migrator']);
    }
  });

  it('creates a draft city and updates only its own columns', async () => {
    const created = await createTenant(SLUG);
    const id = created.rows[0]?.id;
    expect(id).toBeDefined();

    const draft = await readTenant(SLUG);
    expect(draft).toMatchObject({
      id,
      name: 'Ciudad de prueba',
      status: 'draft',
      timezone: 'America/Bogota',
      locales: ['es', 'en'],
      defaultZoom: 12,
      theme: VERDE_PACIFICO,
    });
    expect(draft?.center).toEqual({ lng: -76.5, lat: 3.4 });

    await app.db.execute(sql`SELECT update_tenant(${id}::uuid, NULL, 'active', NULL)`);
    await app.db.execute(sql`
      SELECT update_tenant_settings(${id}::uuid, NULL, -76.6, 3.5, 13::smallint, '{es}'::text[], 'es')`);

    const updated = await readTenant(SLUG);
    expect(updated).toMatchObject({
      name: 'Ciudad de prueba',
      status: 'active',
      defaultZoom: 13,
      locales: ['es'],
      theme: VERDE_PACIFICO,
    });
    expect(updated?.center).toEqual({ lng: -76.6, lat: 3.5 });
  });

  it('rejects every reserved slug, in sync with RESERVED_CITY_SLUGS', async () => {
    for (const slug of RESERVED_CITY_SLUGS) {
      await expectPgError(createTenant(slug), INVALID_PARAMETER);
    }
  });

  it('rejects a slug with the wrong format, or one that exists', async () => {
    for (const slug of ['Cali', 'a', 'con espacio', 'doble--guion', '-cali']) {
      await expectPgError(createTenant(slug), INVALID_PARAMETER);
    }
    await expectPgError(createTenant(SLUG), UNIQUE_VIOLATION);
  });

  it('validates its inputs', async () => {
    const id = (await readTenant(SLUG))?.id;
    await expectPgError(
      createTenant('ciudad-ru', { locales: '{ru}', defaultLocale: 'ru' }),
      CHECK_VIOLATION,
    );
    await expectPgError(
      app.db.execute(sql`SELECT update_tenant(${id}::uuid, NULL, NULL, 'Mars/Olympus')`),
      INVALID_PARAMETER,
    );
    await expectPgError(
      app.db.execute(sql`SELECT update_tenant(${id}::uuid, '   ', NULL, NULL)`),
      INVALID_PARAMETER,
    );
    await expectPgError(
      app.db.execute(sql`SELECT update_tenant(${id}::uuid, NULL, 'closed', NULL)`),
      CHECK_VIOLATION,
    );
    await expectPgError(
      app.db.execute(
        sql`SELECT update_tenant_settings(${id}::uuid, '[]'::jsonb, NULL, NULL, NULL, NULL, NULL)`,
      ),
      INVALID_PARAMETER,
    );
    await expectPgError(
      app.db.execute(
        sql`SELECT update_tenant_settings(${id}::uuid, NULL, 200, 3.4, NULL, NULL, NULL)`,
      ),
      INVALID_PARAMETER,
    );
    await expectPgError(
      app.db.execute(
        sql`SELECT update_tenant_settings(${id}::uuid, NULL, NULL, NULL, 0::smallint, NULL, NULL)`,
      ),
      INVALID_PARAMETER,
    );
    await expectPgError(
      app.db.execute(
        sql`SELECT update_tenant_settings(${id}::uuid, NULL, NULL, NULL, NULL, '{en}'::text[], NULL)`,
      ),
      CHECK_VIOLATION,
    );
  });

  it('reports a city that does not exist', async () => {
    await expectPgError(
      app.db.execute(sql`SELECT update_tenant(gen_random_uuid(), 'x', NULL, NULL)`),
      NO_DATA_FOUND,
    );
  });
});
