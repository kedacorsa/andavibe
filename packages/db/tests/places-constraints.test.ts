import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { places } from '../src/schema';
import { createTestCity, deleteTestCity, type TestCity } from './fixtures';
import { expectPgError } from './helpers';

const CHECK_VIOLATION = '23514';
const CITY = 'test-city-drafts';

const migrator = createDbClient(requireEnv('DATABASE_TEST_MIGRATOR_URL'), { max: 1 });
const app = createDbClient(requireEnv('DATABASE_TEST_URL'), { max: 1 });
let city: TestCity;

beforeAll(async () => {
  city = await createTestCity(migrator, CITY);
});

afterAll(async () => {
  await deleteTestCity(migrator, CITY);
  await Promise.all([migrator.close(), app.close()]);
});

describe('places_complete_unless_draft_check (D-036)', () => {
  const insert = (slug: string, status: 'draft' | 'published' | 'archived') =>
    app.withTenant({ tenantId: city.tenantId }, (tx) =>
      tx.insert(places).values({ tenantId: city.tenantId, slug, status }),
    );

  it('lets a draft go without category or location', async () => {
    await expect(insert('borrador-sin-datos', 'draft')).resolves.toBeDefined();
  });

  it('refuses a published or archived place without them', async () => {
    await expectPgError(insert('publicado-sin-datos', 'published'), CHECK_VIOLATION);
    await expectPgError(insert('archivado-sin-datos', 'archived'), CHECK_VIOLATION);
  });
});
