import { Router } from 'express';
import type { AppDeps } from '../../app';
import { csrf } from '../../middleware/csrf';
import { session } from '../../middleware/session';
import { createAuthController } from './auth.controller';

/** /v1/auth. Writes go through CSRF; the token itself is a read. */
export function authRoutes(deps: AppDeps): Router {
  const controller = createAuthController(deps);
  const router = Router();
  router.use(session(deps), csrf(deps));
  router.get('/csrf', controller.csrfToken);
  return router;
}
