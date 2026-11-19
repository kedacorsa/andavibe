import {
  adminPlacesQuerySchema,
  createPlaceInputSchema,
  emptyBodySchema,
  idParamsSchema,
  placeMediaInputSchema,
  updatePlaceInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createAdminPlacesController } from './admin-places.controller';

/**
 * Places in the city panel. Mounted under /v1/{city}/admin/places, behind the panel limits
 * and two-factor. Each route checks its permission (docs/05-permisos.md) before validating.
 */
export function adminPlacesRoutes(deps: AppDeps): Router {
  const controller = createAdminPlacesController(deps);
  const can = (action: Parameters<typeof authorize>[1]) => authorize(deps, action);
  const id = validate({ params: idParamsSchema });
  const router = Router({ mergeParams: true });
  router.get(
    '/',
    can('content.viewDrafts'),
    validate({ query: adminPlacesQuerySchema }),
    controller.list,
  );
  router.post(
    '/',
    can('content.edit'),
    validate({ body: createPlaceInputSchema }),
    controller.create,
  );
  router.get('/:id', can('content.viewDrafts'), id, controller.show);
  router.patch(
    '/:id',
    can('content.edit'),
    validate({ params: idParamsSchema, body: updatePlaceInputSchema }),
    controller.update,
  );
  router.put(
    '/:id/media',
    can('content.edit'),
    validate({ params: idParamsSchema, body: placeMediaInputSchema }),
    controller.setMedia,
  );
  // Status changes take no body; a body with fields is refused (control 14).
  const idOnly = validate({ params: idParamsSchema, body: emptyBodySchema });
  router.post('/:id/publish', can('content.publish'), idOnly, controller.transition('publish'));
  router.post('/:id/unpublish', can('content.publish'), idOnly, controller.transition('unpublish'));
  router.post('/:id/archive', can('content.archive'), idOnly, controller.transition('archive'));
  return router;
}
