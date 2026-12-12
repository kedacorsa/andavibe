import { createDbClient } from '@andavibe/db';
import { createApp } from './app';
import { loadConfig } from './config';
import { createTurnstileVerifier } from './lib/captcha';
import { createCloudinaryStore, type MediaStore, MemoryMediaStore } from './lib/cloudinary';
import { createGoogleOAuth } from './lib/google';
import { createLogger } from './lib/logger';
import { createFileMailer, createResendMailer, type Mailer, MemoryMailer } from './lib/mailer';
import { DEFAULT_RATE_LIMITS } from './lib/rate-limit';
import { createRedis } from './lib/redis';
import { createHttpWebCache, MemoryWebCache, type WebCache } from './lib/web-cache';
import { startInteractionsQueue } from './modules/interactions/interactions.queue';

// Limits from docs/08-escalabilidad.md: no query or request runs forever.
const STATEMENT_TIMEOUT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 30_000;
const SHUTDOWN_GRACE_MS = 10_000;

const config = loadConfig();
const logger = createLogger();
const db = createDbClient(config.databaseUrl, {
  max: config.dbPoolMax,
  statementTimeoutMs: STATEMENT_TIMEOUT_MS,
});
const redis = createRedis(config.redisUrl);

function createMailer(): Mailer {
  const { transport, from, resendApiKey } = config.mail;
  if (transport === 'resend' && resendApiKey)
    return createResendMailer({ apiKey: resendApiKey, from });
  if (transport === 'file') return createFileMailer(new URL('../.mail/', import.meta.url), from);
  return new MemoryMailer();
}

function createMediaStore(): MediaStore {
  const media = config.media;
  return media.transport === 'cloudinary' ? createCloudinaryStore(media) : new MemoryMediaStore();
}

/** Without a secret (local work) the API keeps the tags to itself; production requires one. */
function createWebCache(): WebCache {
  const secret = config.revalidateSecret;
  return secret
    ? createHttpWebCache({ webUrl: config.webUrl, secret, logger })
    : new MemoryWebCache();
}

const server = createApp({
  config,
  db,
  redis,
  logger,
  rateLimits: DEFAULT_RATE_LIMITS,
  mailer: createMailer(),
  media: createMediaStore(),
  webCache: createWebCache(),
  captcha: createTurnstileVerifier({ secret: config.captchaSecret, logger }),
  google: config.google ? createGoogleOAuth(config.google) : null,
}).listen(config.port, () => {
  logger.info({ port: config.port }, 'api listening');
});
server.requestTimeout = REQUEST_TIMEOUT_MS;
const interactionsQueue = startInteractionsQueue({ config, db, redis, logger });

/** Finishes in-flight requests and the running queue job before closing connections (docs/08-escalabilidad.md). */
function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  setTimeout(() => {
    logger.error('forced exit after shutdown grace period');
    process.exit(1);
  }, SHUTDOWN_GRACE_MS).unref();

  server.close(() => {
    void interactionsQueue
      .close()
      .catch((error: unknown) => {
        logger.error({ err: error }, 'interactions queue did not close');
      })
      .then(() => Promise.allSettled([db.close(), redis.quit()]))
      .then(() => {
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
