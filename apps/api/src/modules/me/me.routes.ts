import { Router } from 'express';
import type { AppDeps } from '../../app';
import { csrf } from '../../middleware/csrf';
import { requireSession, session } from '../../middleware/session';
import { createMeController } from './me.controller';

/** /v1/me. User data is never cached (docs/08-escalabilidad.md). */
export function meRoutes(deps: AppDeps): Router {
  const controller = createMeController(deps);
  const router = Router();
  router.use(session(deps), csrf(deps), requireSession);
  router.get('/', controller.show);
  return router;
}
