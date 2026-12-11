import { emptyBodySchema, updateMeInputSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { csrf } from '../../middleware/csrf';
import { requireMfa, requireSession, session } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import { createMeController } from './me.controller';

/** /v1/me. User data is never cached (docs/08-escalabilidad.md). */
export function meRoutes(deps: AppDeps): Router {
  const controller = createMeController(deps);
  const router = Router();
  router.use(session(deps), csrf(deps), requireSession);
  router.get('/', controller.show);
  router.patch('/', validate({ body: updateMeInputSchema }), controller.update);
  // Team accounts delete only from a session that passed two-factor (D-037, D-079).
  router.delete('/', requireMfa(deps), validate({ body: emptyBodySchema }), controller.remove);
  return router;
}
