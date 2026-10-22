import { type RequestHandler, Router } from 'express';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import { sendData } from '../../lib/respond';
import { csrf } from '../../middleware/csrf';
import { requireSession, session } from '../../middleware/session';
import { getMe } from './me.service';

/** /v1/me. User data is never cached (docs/08-escalabilidad.md). */
export function meRoutes(deps: AppDeps): Router {
  const show: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    sendData(res, await getMe(deps, current.user.id));
  };
  const router = Router();
  router.use(session(deps), csrf(deps), requireSession);
  router.get('/', show);
  return router;
}
