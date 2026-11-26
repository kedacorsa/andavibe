import { createZoneInputSchema, idParamsSchema, updateZoneInputSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createAdminZonesController } from './admin-zones.controller';

/** Zones in the city panel, under /v1/{city}/admin/zones. Admin and superadmin only. */
export function adminZonesRoutes(deps: AppDeps): Router {
  const controller = createAdminZonesController(deps);
  const canManage = authorize(deps, 'zones.manage');
  const router = Router({ mergeParams: true });
  router.get('/', canManage, controller.list);
  router.post('/', canManage, validate({ body: createZoneInputSchema }), controller.create);
  router.patch(
    '/:id',
    canManage,
    validate({ params: idParamsSchema, body: updateZoneInputSchema }),
    controller.update,
  );
  return router;
}
