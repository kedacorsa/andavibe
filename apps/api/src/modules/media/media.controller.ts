import type { adminMediaQuerySchema, registerMediaInputSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { sendData, sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { listMediaLibrary, registerMedia, signMediaUpload } from './media.service';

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

  return { sign, register, list };
}
