import type {
  adminPlacesQuerySchema,
  createPlaceInputSchema,
  idParamsSchema,
  placeMediaInputSchema,
  updatePlaceInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData, sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { getPanelPlace, listPanelPlaces } from './admin-places.read';
import {
  changePanelPlaceStatus,
  createPanelPlace,
  setPanelPlaceMedia,
  updatePanelPlace,
} from './admin-places.service';

/** Panel endpoints for places (docs/03-api.md). Nothing here is cached. */
export function createAdminPlacesController(deps: AppDeps) {
  const idOf = (res: Parameters<RequestHandler>[1]) =>
    inputOf<typeof idParamsSchema>(res, 'params').id;

  /** GET /v1/{city}/admin/places */
  const list: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof adminPlacesQuerySchema>(res, 'query');
    const { data, page } = await listPanelPlaces(deps, tenantOf(res), query);
    sendList(res, data, page);
  };

  /** GET /v1/{city}/admin/places/{id} */
  const show: RequestHandler = async (_req, res) => {
    sendData(res, await getPanelPlace(deps, tenantOf(res), idOf(res)));
  };

  /** POST /v1/{city}/admin/places */
  const create: RequestHandler = async (req, res) => {
    const input = inputOf<typeof createPlaceInputSchema>(res, 'body');
    sendData(res, await createPanelPlace(deps, tenantOf(res), auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/{city}/admin/places/{id} */
  const update: RequestHandler = async (req, res) => {
    const input = inputOf<typeof updatePlaceInputSchema>(res, 'body');
    sendData(
      res,
      await updatePanelPlace(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input),
    );
  };

  /** PUT /v1/{city}/admin/places/{id}/media */
  const setMedia: RequestHandler = async (req, res) => {
    const input = inputOf<typeof placeMediaInputSchema>(res, 'body');
    sendData(
      res,
      await setPanelPlaceMedia(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input),
    );
  };

  /** POST /v1/{city}/admin/places/{id}/publish, /unpublish and /archive */
  const transition =
    (name: 'publish' | 'unpublish' | 'archive'): RequestHandler =>
    async (req, res) => {
      sendData(
        res,
        await changePanelPlaceStatus(deps, tenantOf(res), auditActorOf(req, res), idOf(res), name),
      );
    };

  return { list, show, create, update, setMedia, transition };
}
