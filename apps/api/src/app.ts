import type { DbClient } from '@andavibe/db';
import express, { Router } from 'express';
import type { Config } from './config';
import type { Logger } from './lib/logger';
import type { Mailer } from './lib/mailer';
import { createLimiter, type RateLimits } from './lib/rate-limit';
import type { Redis } from './lib/redis';
import { cors } from './middleware/cors';
import { csrf } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { securityHeaders } from './middleware/headers';
import { rateLimit, rateLimitPerUser } from './middleware/rate-limit';
import { requestLog } from './middleware/request-log';
import { requireMfa, requireSession, session } from './middleware/session';
import { tenant } from './middleware/tenant';
import { authRoutes } from './modules/auth/auth.routes';
import { categoriesRoutes } from './modules/categories/categories.routes';
import { healthRoutes } from './modules/health/health.routes';
import { meRoutes } from './modules/me/me.routes';
import { placesRoutes } from './modules/places/places.routes';
import { routesRoutes } from './modules/routes/routes.routes';
import { cityConfigRoutes, tenantsRoutes } from './modules/tenants/tenants.routes';
import { zonesRoutes } from './modules/zones/zones.routes';

/** Body size limit for JSON requests (D-031). */
export const MAX_BODY = '16kb';

/** Everything the app talks to. Passed in, so tests can swap any piece. */
export interface AppDeps {
  config: Config;
  db: DbClient;
  redis: Redis;
  logger: Logger;
  rateLimits: RateLimits;
  mailer: Mailer;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.config.trustProxy);

  // Order from docs/03-api.md.
  app.use(securityHeaders({ hsts: deps.config.env === 'production' }));
  app.use(cors(deps.config.corsOrigins));
  app.use(requestLog(deps.logger));
  app.use(express.json({ limit: MAX_BODY }));

  const publicLimit = rateLimit(createLimiter(deps.redis, 'public', deps.rateLimits.publicRead));
  app.use(healthRoutes(deps, publicLimit));

  const v1 = Router();
  v1.use(publicLimit);

  v1.use('/auth', authRoutes(deps));
  v1.use('/tenants', tenantsRoutes(deps));
  v1.use('/me', meRoutes(deps));
  // One budget per user across the city and platform panels.
  const adminLimit = rateLimitPerUser(createLimiter(deps.redis, 'admin', deps.rateLimits.admin));
  // Platform panel. Its endpoints arrive in sprint 3; the two-factor guard is here from now.
  const platform = Router();
  platform.use(session(deps), csrf(deps), requireSession, adminLimit, requireMfa(deps));
  v1.use('/admin', platform);

  // Routes under /v1/{city}. Fixed first segments (RESERVED_CITY_SLUGS) are mounted above this.
  const city = Router({ mergeParams: true });
  // City panel: a session that passed two-factor (D-037). Endpoints are added per module.
  const cityAdmin = Router({ mergeParams: true });
  cityAdmin.use(requireSession, adminLimit, requireMfa(deps));
  city.use('/admin', cityAdmin);
  city.use('/categories', categoriesRoutes(deps));
  city.use('/zones', zonesRoutes(deps));
  city.use('/places', placesRoutes(deps));
  city.use('/routes', routesRoutes(deps));
  city.use('/', cityConfigRoutes(deps));
  v1.use('/:city', tenant(deps), session(deps), csrf(deps), city);
  app.use('/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}
