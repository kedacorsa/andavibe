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
      ? 'Seed cargado: Cali, categorías, zonas, superadmin de desarrollo y 5 lugares de muestra.\n'
      : 'Seed omitido: la ciudad cali ya existe. Se actualizaron la contraseña y el doble factor del superadmin.\n',
  );
} finally {
  await client.close();
}
