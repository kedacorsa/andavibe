import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { requireEnv } from './env';

const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));

/** Applies pending migrations with the migrator role. The API never runs this. */
export async function runMigrations(connectionString: string): Promise<void> {
  const pool = new Pool({ connectionString, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runMigrations(requireEnv('DATABASE_MIGRATOR_URL'));
  process.stdout.write('Migraciones aplicadas.\n');
}
