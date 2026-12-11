import type { updateMeInputSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { clearCookie } from '../../lib/cookies';
import { AppError } from '../../lib/errors';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { deleteMe, getMe, updateMe } from './me.service';

export function createMeController(deps: AppDeps) {
  /** GET /v1/me */
  const show: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    sendData(res, await getMe(deps, current.user.id, current.mfaVerified));
  };

  /** PATCH /v1/me */
  const update: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    const input = inputOf<typeof updateMeInputSchema>(res, 'body');
    sendData(res, await updateMe(deps, current.user.id, current.mfaVerified, input));
  };

  /** DELETE /v1/me: the account and everything that hangs from it (D-079). */
  const remove: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    await deleteMe(deps, current.user.id);
    clearCookie(res, deps.config, deps.config.cookies.session);
    res.status(204).end();
  };

  return { show, update, remove };
}
