import { listQuerySchema, localeQuerySchema, slugParamsSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { validate } from '../../middleware/validate';
import { createRoutesController } from './routes.controller';

/** Public routes of a city. Mounted under /v1/{city}/routes. */
export function routesRoutes(deps: AppDeps): Router {
  const controller = createRoutesController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', validate({ query: listQuerySchema }), controller.list);
  router.get(
    '/:slug',
    validate({ params: slugParamsSchema, query: localeQuerySchema }),
    controller.detail,
  );
  return router;
}
