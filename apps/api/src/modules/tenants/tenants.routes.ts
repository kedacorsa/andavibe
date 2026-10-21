import { paginationSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { validate } from '../../middleware/validate';
import { createTenantsController } from './tenants.controller';

/** /v1/tenants: the list of active cities. */
export function tenantsRoutes(deps: AppDeps): Router {
  const controller = createTenantsController(deps);
  const router = Router();
  router.get('/', validate({ query: paginationSchema }), controller.list);
  return router;
}

/** GET /v1/{city}: the city configuration. Mounted on the city router. */
export function cityConfigRoutes(deps: AppDeps): Router {
  const controller = createTenantsController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', controller.config);
  return router;
}
