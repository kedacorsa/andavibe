import type {
  createZoneInputSchema,
  idParamsSchema,
  updateZoneInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { createPanelZone, listPanelZones, updatePanelZone } from './admin-zones.service';

/** Panel endpoints for zones (docs/03-api.md, "Ciudad"). */
export function createAdminZonesController(deps: AppDeps) {
  /** GET /v1/{city}/admin/zones */
  const list: RequestHandler = async (_req, res) => {
    sendData(res, await listPanelZones(deps, tenantOf(res)));
  };

  /** POST /v1/{city}/admin/zones */
  const create: RequestHandler = async (req, res) => {
    const input = inputOf<typeof createZoneInputSchema>(res, 'body');
    sendData(res, await createPanelZone(deps, tenantOf(res), auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/{city}/admin/zones/{id} */
  const update: RequestHandler = async (req, res) => {
    const { id } = inputOf<typeof idParamsSchema>(res, 'params');
    const input = inputOf<typeof updateZoneInputSchema>(res, 'body');
    sendData(res, await updatePanelZone(deps, tenantOf(res), auditActorOf(req, res), id, input));
  };

  return { list, create, update };
}
