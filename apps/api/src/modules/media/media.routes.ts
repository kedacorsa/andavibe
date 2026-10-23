import { adminMediaQuerySchema, registerMediaInputSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createMediaController } from './media.controller';

/**
 * Media in the city panel. Mounted under /v1/{city}/admin/media, behind the panel limits
 * and two-factor. Editing and deleting arrive in sprint 3 (D-039).
 */
export function mediaRoutes(deps: AppDeps): Router {
  const controller = createMediaController(deps);
  const canUpload = authorize(deps, 'media.upload');
  const router = Router({ mergeParams: true });
  router.post('/sign', canUpload, controller.sign);
  router.post('/', canUpload, validate({ body: registerMediaInputSchema }), controller.register);
  router.get('/', canUpload, validate({ query: adminMediaQuerySchema }), controller.list);
  return router;
}
