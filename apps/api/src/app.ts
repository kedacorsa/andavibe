import type { DbClient } from '@andavibe/db';
import express from 'express';
import type { Config } from './config';
import type { Logger } from './lib/logger';
import type { Redis } from './lib/redis';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { healthRoutes } from './modules/health/health.routes';

/** Body size limit for JSON requests (D-031). */
export const MAX_BODY = '16kb';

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

  app.use(express.json({ limit: MAX_BODY }));

  app.use(healthRoutes(deps));

  app.use(notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}
