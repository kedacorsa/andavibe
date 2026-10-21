import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createDbClient } from '@andavibe/db';
import type { Express } from 'express';
import type { AppDeps } from '../src/app';
import type { Config } from '../src/config';
import { createLogger } from '../src/lib/logger';
import { createRedis } from '../src/lib/redis';

export const WEB_ORIGIN = 'http://localhost:3000';
export const ADMIN_ORIGIN = 'http://localhost:3001';

export function requireTestEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export function testConfig(): Config {
  return {
    env: 'test',
    port: 0,
    databaseUrl: requireTestEnv('API_TEST_DATABASE_URL'),
    redisUrl: requireTestEnv('API_TEST_REDIS_URL'),
    corsOrigins: [WEB_ORIGIN, ADMIN_ORIGIN],
    trustProxy: 0,
    cookies: { session: 'av_session', csrf: 'av_session_csrf', domain: undefined },
    csrfSecret: 'test-only-csrf-secret-0123456789abcdef',
  };
}

/** Real database and Redis for integration tests (D-032). Close them with closeDeps. */
export function createTestDeps(overrides: Partial<AppDeps> = {}): AppDeps {
  const config = testConfig();
  return {
    config,
    db: createDbClient(config.databaseUrl, { max: 2 }),
    redis: createRedis(config.redisUrl),
    logger: createLogger({ level: 'silent' }),
    ...overrides,
  };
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
