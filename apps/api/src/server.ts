import { createDbClient } from '@andavibe/db';
import { createApp } from './app';
import { loadConfig } from './config';
import { createLogger } from './lib/logger';
import { DEFAULT_RATE_LIMITS } from './lib/rate-limit';
import { createRedis } from './lib/redis';

// Limits from docs/08-escalabilidad.md: no query or request runs forever.
const STATEMENT_TIMEOUT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 30_000;
const SHUTDOWN_GRACE_MS = 10_000;

const config = loadConfig();
const logger = createLogger();
const db = createDbClient(config.databaseUrl, { statementTimeoutMs: STATEMENT_TIMEOUT_MS });
const redis = createRedis(config.redisUrl);

const server = createApp({
  config,
  db,
  redis,
  logger,
  rateLimits: DEFAULT_RATE_LIMITS,
}).listen(config.port, () => {
  logger.info({ port: config.port }, 'api listening');
});
server.requestTimeout = REQUEST_TIMEOUT_MS;

/** Finishes in-flight requests before closing connections (docs/08-escalabilidad.md). */
function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  setTimeout(() => {
    logger.error('forced exit after shutdown grace period');
    process.exit(1);
  }, SHUTDOWN_GRACE_MS).unref();

  server.close(() => {
    void Promise.allSettled([db.close(), redis.quit()]).then(() => {
      process.exit(0);
    });
  });
}

process.once('SIGTERM', () => {
  shutdown('SIGTERM');
});
process.once('SIGINT', () => {
  shutdown('SIGINT');
});
