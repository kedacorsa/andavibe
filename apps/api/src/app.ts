import type { DbClient } from '@andavibe/db';
import express, { Router } from 'express';
import type { Config } from './config';
import type { CaptchaVerifier } from './lib/captcha';
import type { MediaStore } from './lib/cloudinary';
import type { GoogleOAuth } from './lib/google';
import type { WebCache } from './lib/web-cache';
import type { Logger } from './lib/logger';
import type { Mailer } from './lib/mailer';
import { createLimiter, type RateLimits } from './lib/rate-limit';
import type { Redis } from './lib/redis';
import { cors } from './middleware/cors';
import { csrf } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { securityHeaders } from './middleware/headers';
import { rateLimit, rateLimitPerUser } from './middleware/rate-limit';
import { signedByWeb } from './middleware/web-signature';
import { requestLog } from './middleware/request-log';
import { requireMfa, requireSession, session } from './middleware/session';
import { tenant } from './middleware/tenant';
import { adminPlacesRoutes } from './modules/admin-places/admin-places.routes';
import { adminRoutesRoutes } from './modules/admin-routes/admin-routes.routes';
import { adminZonesRoutes } from './modules/admin-zones/admin-zones.routes';
import { cityAuditRoutes, platformAuditRoutes } from './modules/audit/audit.routes';
import { authRoutes } from './modules/auth/auth.routes';
import { categoriesRoutes, platformCategoriesRoutes } from './modules/categories/categories.routes';
import { catalogsRoutes } from './modules/catalogs/catalogs.routes';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes';
import { healthRoutes } from './modules/health/health.routes';
import { mediaRoutes } from './modules/media/media.routes';
import { meRoutes } from './modules/me/me.routes';
import { membersRoutes } from './modules/members/members.routes';
import { placesRoutes } from './modules/places/places.routes';
import { routesRoutes } from './modules/routes/routes.routes';
import { searchRoutes } from './modules/search/search.routes';
import { savedRoutes } from './modules/saved/saved.routes';
import { interactionsRoutes } from './modules/interactions/interactions.routes';
import {
  cityConfigRoutes,
  platformTenantsRoutes,
  settingsRoutes,
  tenantsRoutes,
} from './modules/tenants/tenants.routes';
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
  media: MediaStore;
  webCache: WebCache;
  captcha: CaptchaVerifier;
  /** Null when no Google client is configured: the Google flow answers 404 (D-078). */
  google: GoogleOAuth | null;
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

  const publicLimit = rateLimit(
    createLimiter(deps.redis, 'public', deps.rateLimits.publicRead),
    undefined,
    signedByWeb(deps.config.webSigningSecret),
  );
  app.use(healthRoutes(deps, publicLimit));

  const v1 = Router();

  // The panels go first, outside the public limit, with their own (D-042): per IP before
  // the session lookup, so made-up cookies never reach the database in bulk, then per user
  // and two-factor (D-037). Each ends in its own 404, so it never spends the public budget.
  const panelIpLimit = rateLimit(createLimiter(deps.redis, 'admin-ip', deps.rateLimits.adminByIp));
  const panelUserLimit = rateLimitPerUser(
    createLimiter(deps.redis, 'admin', deps.rateLimits.admin),
  );
  const panelGuards = [requireSession, panelUserLimit, requireMfa(deps)];

  // Platform panel. Its endpoints arrive in sprint 3.
  const platform = Router();
  platform.use(panelIpLimit, session(deps), csrf(deps), ...panelGuards);
  platform.use('/tenants', platformTenantsRoutes(deps));
  platform.use('/categories', platformCategoriesRoutes(deps));
  platform.use('/audit', platformAuditRoutes(deps));
  platform.use(notFoundHandler);
  v1.use('/admin', platform);

  // City panel. Endpoints are added per module.
  const cityAdmin = Router({ mergeParams: true });
  cityAdmin.use(
    panelIpLimit,
    tenant(deps, { scope: 'panel' }),
    session(deps),
    csrf(deps),
    ...panelGuards,
  );
  cityAdmin.use('/places', adminPlacesRoutes(deps));
  cityAdmin.use('/routes', adminRoutesRoutes(deps));
  cityAdmin.use('/media', mediaRoutes(deps));
  cityAdmin.use('/catalogs', catalogsRoutes(deps));
  cityAdmin.use('/dashboard', dashboardRoutes(deps));
  cityAdmin.use('/zones', adminZonesRoutes(deps));
  cityAdmin.use('/members', membersRoutes(deps));
  cityAdmin.use('/audit', cityAuditRoutes(deps));
  cityAdmin.use('/settings', settingsRoutes(deps));
  cityAdmin.use(notFoundHandler);
  v1.use('/:city/admin', cityAdmin);

  v1.use(publicLimit);
  v1.use('/auth', authRoutes(deps));
  v1.use('/tenants', tenantsRoutes(deps));
  v1.use('/me', meRoutes(deps));

  // Routes under /v1/{city}. Fixed first segments (RESERVED_CITY_SLUGS) are mounted above this.
  const city = Router({ mergeParams: true });
  city.use('/categories', categoriesRoutes(deps));
  city.use('/zones', zonesRoutes(deps));
  city.use('/places', placesRoutes(deps));
  city.use('/routes', routesRoutes(deps));
  city.use('/search', searchRoutes(deps));
  city.use('/me', savedRoutes(deps));
  city.use('/interactions', interactionsRoutes(deps));
  city.use('/', cityConfigRoutes(deps));
  v1.use('/:city', tenant(deps), session(deps), csrf(deps), city);
  app.use('/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler(deps.logger));

  return app;
}
