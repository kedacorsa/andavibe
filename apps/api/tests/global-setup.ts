import { createDbClient } from '@andavibe/db';
import { assertSafeToSeed, runMigrations, seedDevelopment } from '@andavibe/db/testing';
import {
  requireTestEnv,
  TEST_SUPERADMIN_PASSWORD,
  TEST_SUPERADMIN_TOTP_SECRET,
  TEST_TOTP_KEY,
} from './helpers';

/** Brings the API test database to the latest migration and loads the Cali seed (D-032). */
export default async function setup(): Promise<void> {
  const migratorUrl = requireTestEnv('API_TEST_MIGRATOR_URL');
  assertSafeToSeed(process.env.NODE_ENV, migratorUrl);
  await runMigrations(migratorUrl);
  const migrator = createDbClient(migratorUrl, { max: 1 });
  try {
    await seedDevelopment(migrator, {
      superadminPassword: TEST_SUPERADMIN_PASSWORD,
      superadminTotp: { secret: TEST_SUPERADMIN_TOTP_SECRET, encryptionKey: TEST_TOTP_KEY },
    });
  } finally {
    await migrator.close();
  }
}
