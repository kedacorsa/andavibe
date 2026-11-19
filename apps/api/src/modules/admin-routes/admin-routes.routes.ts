import {
  adminRoutesQuerySchema,
  createRouteInputSchema,
  emptyBodySchema,
  idParamsSchema,
  routeStopsInputSchema,
  updateRouteInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createAdminRoutesController } from './admin-routes.controller';

/**
 * Routes in the city panel. Mounted under /v1/{city}/admin/routes, behind the panel limits
 * and two-factor, with the same permissions as places (docs/05-permisos.md).
 */
export function adminRoutesRoutes(deps: AppDeps): Router {
  const controller = createAdminRoutesController(deps);
  const can = (action: Parameters<typeof authorize>[1]) => authorize(deps, action);
  const router = Router({ mergeParams: true });
  router.get(
    '/',
    can('content.viewDrafts'),
    validate({ query: adminRoutesQuerySchema }),
    controller.list,
  );
  router.post(
    '/',
    can('content.edit'),
    validate({ body: createRouteInputSchema }),
    controller.create,
  );
  router.get(
    '/:id',
    can('content.viewDrafts'),
    validate({ params: idParamsSchema }),
    controller.show,
  );
  router.patch(
    '/:id',
    can('content.edit'),
    validate({ params: idParamsSchema, body: updateRouteInputSchema }),
    controller.update,
  );
  router.put(
    '/:id/stops',
    can('content.edit'),
    validate({ params: idParamsSchema, body: routeStopsInputSchema }),
    controller.setStops,
  );
  const idOnly = validate({ params: idParamsSchema, body: emptyBodySchema });
  router.post('/:id/publish', can('content.publish'), idOnly, controller.transition('publish'));
  router.post('/:id/unpublish', can('content.publish'), idOnly, controller.transition('unpublish'));
  router.post('/:id/archive', can('content.archive'), idOnly, controller.transition('archive'));
  return router;
}
