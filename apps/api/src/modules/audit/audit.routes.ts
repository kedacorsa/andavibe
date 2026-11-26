import { auditQuerySchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createAuditController } from './audit.controller';

/** The city audit log, under /v1/{city}/admin/audit. Admin and superadmin only. */
export function cityAuditRoutes(deps: AppDeps): Router {
  const controller = createAuditController(deps);
  const router = Router({ mergeParams: true });
  router.get(
    '/',
    authorize(deps, 'audit.view'),
    validate({ query: auditQuerySchema }),
    controller.city,
  );
  return router;
}

/** The global audit log, under /v1/admin/audit. Superadmin only. */
export function platformAuditRoutes(deps: AppDeps): Router {
  const controller = createAuditController(deps);
  const router = Router();
  router.get(
    '/',
    authorize(deps, 'platform.audit'),
    validate({ query: auditQuerySchema }),
    controller.platform,
  );
  return router;
}
