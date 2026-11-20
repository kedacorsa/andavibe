import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { createCatalogsController } from './catalogs.controller';

/** The catalogs of the panel forms, under /v1/{city}/admin/catalogs. Editor and up (D-058). */
export function catalogsRoutes(deps: AppDeps): Router {
  const controller = createCatalogsController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', authorize(deps, 'content.viewDrafts'), controller.show);
  return router;
}
