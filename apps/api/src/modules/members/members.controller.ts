import type {
  idParamsSchema,
  inviteMemberInputSchema,
  updateMemberInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { changeMemberRole, inviteMember, listTeam, removeMember } from './members.service';

/** Panel endpoints for the city team (docs/03-api.md, "Ciudad"). */
export function createMembersController(deps: AppDeps) {
  const idOf = (res: Parameters<RequestHandler>[1]) =>
    inputOf<typeof idParamsSchema>(res, 'params').id;

  /** GET /v1/{city}/admin/members */
  const list: RequestHandler = async (_req, res) => {
    sendData(res, await listTeam(deps, tenantOf(res)));
  };

  /** POST /v1/{city}/admin/members */
  const invite: RequestHandler = async (req, res) => {
    const input = inputOf<typeof inviteMemberInputSchema>(res, 'body');
    sendData(res, await inviteMember(deps, tenantOf(res), auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/{city}/admin/members/{id} */
  const update: RequestHandler = async (req, res) => {
    const input = inputOf<typeof updateMemberInputSchema>(res, 'body');
    sendData(
      res,
      await changeMemberRole(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input),
    );
  };

  /** DELETE /v1/{city}/admin/members/{id} */
  const remove: RequestHandler = async (req, res) => {
    await removeMember(deps, tenantOf(res), auditActorOf(req, res), idOf(res));
    res.status(204).end();
  };

  return { list, invite, update, remove };
}
