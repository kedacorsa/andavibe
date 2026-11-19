import { parseSecretKey } from '@andavibe/shared/secret-box';
import { createDbClient } from '../src/client';
import { requireEnv } from '../src/env';
import { assertSafeToSeed, seedDevelopment } from './seed';

// Development data only. Never run against production (D-017).
const connectionString = requireEnv('DATABASE_MIGRATOR_URL');
assertSafeToSeed(process.env.NODE_ENV, connectionString);

const client = createDbClient(connectionString, { max: 1 });
try {
  const result = await seedDevelopment(client, {
    superadminPassword: requireEnv('SEED_SUPERADMIN_PASSWORD'),
    superadminTotp: {
      secret: requireEnv('SEED_SUPERADMIN_TOTP_SECRET'),
      encryptionKey: parseSecretKey(requireEnv('TOTP_ENCRYPTION_KEY')),
    },
  });
  process.stdout.write(
    result === 'created'
      ? 'Seed loaded: Cali, categories, zones, dev superadmin and 5 sample places.\n'
      : 'Seed skipped: the cali tenant already exists. Superadmin password and two-factor updated.\n',
  );
} finally {
  await client.close();
}
