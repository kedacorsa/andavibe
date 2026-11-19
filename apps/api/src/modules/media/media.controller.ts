import type {
  adminMediaQuerySchema,
  idParamsSchema,
  registerMediaInputSchema,
  updateMediaInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData, sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { AppError } from '../../lib/errors';
import {
  editMedia,
  listMediaLibrary,
  registerMedia,
  removeMedia,
  signMediaUpload,
} from './media.service';

/** Panel endpoints for media (docs/03-api.md). Nothing here is cached. */
export function createMediaController(deps: AppDeps) {
  /** POST /v1/{city}/admin/media/sign */
  const sign: RequestHandler = (_req, res) => {
    sendData(res, signMediaUpload(deps, tenantOf(res)));
  };

  /** POST /v1/{city}/admin/media */
  const register: RequestHandler = async (req, res) => {
    const input = inputOf<typeof registerMediaInputSchema>(res, 'body');
    sendData(res, await registerMedia(deps, tenantOf(res), auditActorOf(req, res), input), 201);
  };

  /** GET /v1/{city}/admin/media */
  const list: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof adminMediaQuerySchema>(res, 'query');
    const { data, page } = await listMediaLibrary(deps, tenantOf(res), query);
    sendList(res, data, page);
  };

  const idOf = (res: Parameters<RequestHandler>[1]) =>
    inputOf<typeof idParamsSchema>(res, 'params').id;

  /** PATCH /v1/{city}/admin/media/{id} */
  const update: RequestHandler = async (req, res) => {
    const input = inputOf<typeof updateMediaInputSchema>(res, 'body');
    sendData(res, await editMedia(deps, tenantOf(res), auditActorOf(req, res), idOf(res), input));
  };

  /** DELETE /v1/{city}/admin/media/{id} */
  const remove: RequestHandler = async (req, res) => {
    const role = res.locals.role;
    if (!role) throw new AppError('forbidden');
    await removeMedia(deps, tenantOf(res), { ...auditActorOf(req, res), role }, idOf(res));
    res.status(204).end();
  };

  return { sign, register, list, update, remove };
}
