import type { DbClient } from '@andavibe/db';
import express from 'express';
import type { Config } from './config';
import type { Logger } from './lib/logger';
import type { Redis } from './lib/redis';
import { healthRoutes } from './modules/health/health.routes';

/** Everything the app talks to. Passed in, so tests can swap any piece. */
export interface AppDeps {
  config: Config;
  db: DbClient;
  redis: Redis;
  logger: Logger;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(healthRoutes(deps));

  return app;
}
