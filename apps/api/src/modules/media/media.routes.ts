import { adminMediaQuerySchema, emptyBodySchema, registerMediaInputSchema } from '@andavibe/shared';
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
  // Takes no body; a body with fields is refused (control 14).
  router.post('/sign', canUpload, validate({ body: emptyBodySchema }), controller.sign);
  router.post('/', canUpload, validate({ body: registerMediaInputSchema }), controller.register);
  router.get('/', canUpload, validate({ query: adminMediaQuerySchema }), controller.list);
  return router;
}
