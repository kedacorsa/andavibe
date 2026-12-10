import { searchQuerySchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { createLimiter } from '../../lib/rate-limit';
import { rateLimit } from '../../middleware/rate-limit';
import { validate } from '../../middleware/validate';
import { createSearchController } from './search.controller';

/** Public search of a city. Mounted under /v1/{city}/search, with its own limit. */
export function searchRoutes(deps: AppDeps): Router {
  const controller = createSearchController(deps);
  const limit = rateLimit(createLimiter(deps.redis, 'search', deps.rateLimits.search));
  const router = Router({ mergeParams: true });
  router.get('/', limit, validate({ query: searchQuerySchema }), controller.find);
  return router;
}
