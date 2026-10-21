import { requireEnv } from '../src/env';
import { runMigrations } from '../src/migrate';

/** Brings the test database to the latest migration before any test file runs. */
export default async function setup(): Promise<void> {
  await runMigrations(requireEnv('DATABASE_TEST_MIGRATOR_URL'));
}
