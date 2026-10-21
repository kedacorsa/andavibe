import { listQuerySchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { validate } from '../../middleware/validate';
import { createZonesController } from './zones.controller';

/** Mounted under /v1/{city}/zones. */
export function zonesRoutes(deps: AppDeps): Router {
  const controller = createZonesController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', validate({ query: listQuerySchema }), controller.list);
  return router;
}
