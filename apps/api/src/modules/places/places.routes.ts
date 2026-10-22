import { localeQuerySchema, placesQuerySchema, slugParamsSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { validate } from '../../middleware/validate';
import { createPlacesController } from './places.controller';

/** Public places of a city. Mounted under /v1/{city}/places. */
export function placesRoutes(deps: AppDeps): Router {
  const controller = createPlacesController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', validate({ query: placesQuerySchema }), controller.list);
  router.get(
    '/:slug',
    validate({ params: slugParamsSchema, query: localeQuerySchema }),
    controller.detail,
  );
  return router;
}
