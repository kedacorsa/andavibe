import {
  createTenantInputSchema,
  idParamsSchema,
  paginationSchema,
  updateSettingsInputSchema,
  updateTenantInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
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

/** The city settings, under /v1/{city}/admin/settings. Admin and superadmin only. */
export function settingsRoutes(deps: AppDeps): Router {
  const controller = createTenantsController(deps);
  const canManage = authorize(deps, 'settings.manage');
  const router = Router({ mergeParams: true });
  router.get('/', canManage, controller.settings);
  router.patch(
    '/',
    canManage,
    validate({ body: updateSettingsInputSchema }),
    controller.changeSettings,
  );
  return router;
}

/** Cities of the platform, under /v1/admin/tenants. Superadmin only (D-050). */
export function platformTenantsRoutes(deps: AppDeps): Router {
  const controller = createTenantsController(deps);
  const canManage = authorize(deps, 'platform.tenants');
  const router = Router();
  router.get('/', canManage, validate({ query: paginationSchema }), controller.platformList);
  router.post(
    '/',
    canManage,
    validate({ body: createTenantInputSchema }),
    controller.platformCreate,
  );
  router.patch(
    '/:id',
    canManage,
    validate({ params: idParamsSchema, body: updateTenantInputSchema }),
    controller.platformUpdate,
  );
  return router;
}
