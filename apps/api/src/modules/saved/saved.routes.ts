import {
  emptyBodySchema,
  favoriteParamsSchema,
  listQuerySchema,
  visitParamsSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { createLimiter } from '../../lib/rate-limit';
import { rateLimitPerUser } from '../../middleware/rate-limit';
import { requireSession } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import { createSavedController } from './saved.controller';

/**
 * /v1/{city}/me: favorites and "ya fui" (D-080). Needs a session; never cached. Writes count
 * against 120 a minute per user.
 */
export function savedRoutes(deps: AppDeps): Router {
  const controller = createSavedController(deps);
  const writes = rateLimitPerUser(createLimiter(deps.redis, 'saved', deps.rateLimits.savedWrites));
  const router = Router({ mergeParams: true });
  router.use(requireSession);

  const favorite = { params: favoriteParamsSchema };
  const visit = { params: visitParamsSchema };
  const write = (params: typeof favorite | typeof visit) =>
    [writes, validate({ ...params, body: emptyBodySchema })] as const;

  router.get('/favorites', validate({ query: listQuerySchema }), controller.favorites);
  router.get('/favorites/:type/:id', validate(favorite), controller.favorite);
  router.put('/favorites/:type/:id', ...write(favorite), controller.save);
  router.delete('/favorites/:type/:id', ...write(favorite), controller.unsave);

  router.get('/visits', validate({ query: listQuerySchema }), controller.visitsList);
  router.get('/visits/:placeId', validate(visit), controller.visit);
  router.put('/visits/:placeId', ...write(visit), controller.markVisit);
  router.delete('/visits/:placeId', ...write(visit), controller.unmarkVisit);
  return router;
}
