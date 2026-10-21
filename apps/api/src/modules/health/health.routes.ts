import { Router } from 'express';
import type { AppDeps } from '../../app';
import { createHealthController } from './health.controller';

/** Service routes outside /v1: the root name, liveness and readiness. */
export function healthRoutes(deps: Pick<AppDeps, 'db' | 'redis' | 'logger'>): Router {
  const controller = createHealthController(deps);
  const router = Router();
  router.get('/', controller.root);
  router.get('/healthz', controller.live);
  router.get('/readyz', controller.ready);
  return router;
}
