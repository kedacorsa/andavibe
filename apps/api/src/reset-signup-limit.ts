import { createRedis } from './lib/redis';

// pnpm e2e:reset-signup-limit: empties the sign-up limit (5 an hour per IP, D-078) of a local
// Redis, so the web walkthrough, which creates two accounts per run, can run again within the
// hour. Playwright runs it before the web walkthroughs (D-060). Never against a remote Redis.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const url = process.env.REDIS_URL;
if (!url) throw new Error('Falta la variable de entorno REDIS_URL');
if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
  throw new Error('Solo se reinicia el límite de registro en un Redis local');
}

const redis = createRedis(url);
try {
  let removed = 0;
  let cursor = '0';
  do {
    const [next, keys] = await redis.scan(cursor, 'MATCH', 'rl:register:*', 'COUNT', 100);
    cursor = next;
    if (keys.length > 0) removed += await redis.del(keys);
  } while (cursor !== '0');
  process.stdout.write(`Límite de registro reiniciado (${String(removed)} claves).\n`);
} finally {
  redis.disconnect();
}
