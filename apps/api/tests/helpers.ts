import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createDbClient } from '@andavibe/db';
import type { Express } from 'express';
import type { AppDeps } from '../src/app';
import type { Config } from '../src/config';
import { createLogger } from '../src/lib/logger';
import { MemoryCaptcha } from '../src/lib/captcha';
import { MemoryMediaStore } from '../src/lib/cloudinary';
import { MemoryGoogle } from '../src/lib/google';
import { MemoryWebCache } from '../src/lib/web-cache';
import { MemoryMailer } from '../src/lib/mailer';
import { DEFAULT_RATE_LIMITS, type RateLimits } from '../src/lib/rate-limit';
import { createRedis } from '../src/lib/redis';

export const WEB_ORIGIN = 'http://localhost:3000';
export const ADMIN_ORIGIN = 'http://localhost:3001';
/** Password the global setup gives the dev superadmin in the API test database. */
export const TEST_SUPERADMIN_PASSWORD = 'test-superadmin-password';

/** Two-factor encryption key of the API tests; the global setup seeds with the same one. */
export const TEST_TOTP_KEY = Buffer.alloc(32, 1);
/** Base32 two-factor secret the global setup gives the dev superadmin. */
export const TEST_SUPERADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

export function requireTestEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export function testConfig(): Config {
  return {
    env: 'test',
    port: 0,
    databaseUrl: requireTestEnv('API_TEST_DATABASE_URL'),
    dbPoolMax: 2,
    redisUrl: requireTestEnv('API_TEST_REDIS_URL'),
    corsOrigins: [WEB_ORIGIN, ADMIN_ORIGIN],
    trustProxy: 0,
    cookies: { session: 'av_session', csrf: 'av_session_csrf', domain: undefined },
    csrfSecret: 'test-only-csrf-secret-0123456789abcdef',
    totpKey: TEST_TOTP_KEY,
    webUrl: WEB_ORIGIN,
    apiUrl: 'http://localhost:4000',
    captchaSecret: '1x0000000000000000000000000000000AA',
    google: { clientId: 'test-client', clientSecret: 'test-secret' },
    revalidateSecret: undefined,
    webSigningSecret: undefined,
    adminUrl: ADMIN_ORIGIN,
    mail: {
      transport: 'memory',
      from: 'AndaVibe <no-reply@andavibe.test>',
      resendApiKey: undefined,
    },
    media: { transport: 'memory' },
  };
}

/** Real database and Redis for integration tests (D-032). Close them with closeDeps. */
export function createTestDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const config = testConfig();
  return {
    config,
    db: createDbClient(config.databaseUrl, { max: config.dbPoolMax }),
    redis: createRedis(config.redisUrl),
    logger: createLogger({ level: 'silent' }),
    rateLimits: GENEROUS_LIMITS,
    mailer: new MemoryMailer(),
    media: new MemoryMediaStore(),
    webCache: new MemoryWebCache(),
    captcha: new MemoryCaptcha(),
    google: new MemoryGoogle(),
    ...overrides,
  };
}

/** Limits high enough that tests never trip them; rate limit tests use the real ones. */
export const GENEROUS_LIMITS: RateLimits = Object.fromEntries(
  Object.entries(DEFAULT_RATE_LIMITS).map(([name, limit]) => [name, { ...limit, points: 100_000 }]),
) as RateLimits;

export { DEFAULT_RATE_LIMITS };

/** Empties the test Redis. Refuses any database other than the test one (D-032). */
export async function resetRedis(deps: AppDeps): Promise<void> {
  if (!deps.config.redisUrl.endsWith('/1')) throw new Error('Refusing to flush a non-test Redis');
  await deps.redis.flushdb();
}

export async function closeDeps(deps: AppDeps): Promise<void> {
  await Promise.allSettled([deps.db.close(), deps.redis.quit()]);
}

export interface RunningServer {
  url: (path: string) => string;
  close: () => Promise<void>;
}

/** Starts the app on a random local port. */
export async function startServer(app: Express): Promise<RunningServer> {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    url: (path) => `http://127.0.0.1:${String(port)}${path}`,
    close: async () => {
      server.close();
      await once(server, 'close');
    },
  };
}

export interface CsrfPair {
  /** Value for the Cookie header: `name=value`. */
  cookie: string;
  token: string;
}

/** Gets a CSRF cookie and token from the API, as a browser would before a write. */
export async function getCsrf(server: RunningServer): Promise<CsrfPair> {
  const res = await fetch(server.url('/v1/auth/csrf'));
  const setCookie = res.headers.get('set-cookie') ?? '';
  const body = (await res.json()) as { data: { csrfToken: string } };
  const cookie = setCookie.split(';')[0];
  if (!cookie) throw new Error('No CSRF cookie in response');
  return { cookie, token: body.data.csrfToken };
}

/** Headers for a write from the web origin with a valid CSRF pair. */
export function writeHeaders(csrf: CsrfPair, extraCookies: string[] = []): Record<string, string> {
  return {
    origin: WEB_ORIGIN,
    'content-type': 'application/json',
    'x-csrf-token': csrf.token,
    cookie: [csrf.cookie, ...extraCookies].join('; '),
  };
}
