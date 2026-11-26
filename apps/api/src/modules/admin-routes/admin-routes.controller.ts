import type {
  adminRoutesQuerySchema,
  createRouteInputSchema,
  idParamsSchema,
  routeStopsInputSchema,
  updateRouteInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData, sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { getPanelRoute, listPanelRoutes } from './admin-routes.read';
import {
  changePanelRouteStatus,
  createPanelRoute,
  setPanelRouteStops,
  updatePanelRoute,
} from './admin-routes.service';

/** Panel endpoints for routes (docs/03-api.md). Nothing here is cached. */
export function createAdminRoutesController(deps: AppDeps) {
  const idOf = (res: Parameters<RequestHandler>[1]) =>
    inputOf<typeof idParamsSchema>(res, 'params').id;

  /** GET /v1/{city}/admin/routes */
  const list: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof adminRoutesQuerySchema>(res, 'query');
    const { data, page } = await listPanelRoutes(deps, tenantOf(res), query);
    sendList(res, data, page);
  };

  /** GET /v1/{city}/admin/routes/{id} */
  const show: RequestHandler = async (_req, res) => {
    sendData(res, await getPanelRoute(deps, tenantOf(res), idOf(res)));
  };

  /** POST /v1/{city}/admin/routes */
  const create: RequestHandler = async (req, res) => {
    const input = inputOf<typeof createRouteInputSchema>(res, 'body');
    sendData(res, await createPanelRoute(deps, tenantOf(res), auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/{city}/admin/routes/{id} */
  const update: RequestHandler = async (req, res) => {
    const input = inputOf<typeof updateRouteInputSchema>(res, 'body');
    sendData(
      res,
      await updatePanelRoute(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input),
    );
  };

  /** PUT /v1/{city}/admin/routes/{id}/stops */
  const setStops: RequestHandler = async (req, res) => {
    const input = inputOf<typeof routeStopsInputSchema>(res, 'body');
    sendData(
      res,
      await setPanelRouteStops(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input),
    );
  };

  /** POST /v1/{city}/admin/routes/{id}/publish, /unpublish and /archive */
  const transition =
    (name: 'publish' | 'unpublish' | 'archive'): RequestHandler =>
    async (req, res) => {
      sendData(
        res,
        await changePanelRouteStatus(deps, tenantOf(res), auditActorOf(req, res), idOf(res), name),
      );
    };

  return { list, show, create, update, setStops, transition };
}
