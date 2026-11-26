import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { createDashboardController } from './dashboard.controller';

/** The city dashboard, under /v1/{city}/admin/dashboard. Editor and up (D-055). */
export function dashboardRoutes(deps: AppDeps): Router {
  const controller = createDashboardController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', authorize(deps, 'dashboard.view'), controller.show);
  return router;
}
