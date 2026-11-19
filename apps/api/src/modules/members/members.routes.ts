import {
  emptyBodySchema,
  idParamsSchema,
  inviteMemberInputSchema,
  updateMemberInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createMembersController } from './members.controller';

/** The city team, under /v1/{city}/admin/members. Admin and superadmin only. */
export function membersRoutes(deps: AppDeps): Router {
  const controller = createMembersController(deps);
  const canManage = authorize(deps, 'members.manage');
  const router = Router({ mergeParams: true });
  router.get('/', canManage, controller.list);
  router.post('/', canManage, validate({ body: inviteMemberInputSchema }), controller.invite);
  router.patch(
    '/:id',
    canManage,
    validate({ params: idParamsSchema, body: updateMemberInputSchema }),
    controller.update,
  );
  router.delete(
    '/:id',
    canManage,
    validate({ params: idParamsSchema, body: emptyBodySchema }),
    controller.remove,
  );
  return router;
}
