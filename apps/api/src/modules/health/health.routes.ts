import { type RequestHandler, Router } from 'express';
import type { AppDeps } from '../../app';
import { createHealthController } from './health.controller';

/**
 * Service routes outside /v1. GET / shares the public limit; the health checks stay
 * unlimited because the platform polls them to decide where to send traffic.
 */
export function healthRoutes(
  deps: Pick<AppDeps, 'db' | 'redis' | 'logger'>,
  publicLimit: RequestHandler,
): Router {
  const controller = createHealthController(deps);
  const router = Router();
  router.get('/', publicLimit, controller.root);
  router.get('/healthz', controller.live);
  router.get('/readyz', controller.ready);
  return router;
}
