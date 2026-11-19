import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import { sendData } from '../../lib/respond';
import { getMe } from './me.service';

export function createMeController(deps: AppDeps) {
  /** GET /v1/me */
  const show: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    sendData(res, await getMe(deps, current.user.id, current.mfaVerified));
  };

  return { show };
}
