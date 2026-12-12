import { interactionInputSchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { createLimiter } from '../../lib/rate-limit';
import { rateLimit } from '../../middleware/rate-limit';
import { sendData } from '../../lib/respond';
import { inputOf, validate } from '../../middleware/validate';
import { recordInteraction } from './interactions.service';

/** /v1/{city}/interactions: anonymous counts, 60 a minute per IP (docs/03-api.md). */
export function interactionsRoutes(deps: AppDeps): Router {
  const limit = rateLimit(createLimiter(deps.redis, 'interactions', deps.rateLimits.interactions));
  const router = Router({ mergeParams: true });
  router.post('/', limit, validate({ body: interactionInputSchema }), async (_req, res) => {
    await recordInteraction(
      deps,
      tenantOf(res),
      inputOf<typeof interactionInputSchema>(res, 'body'),
    );
    sendData(res, { counted: true }, 202);
  });
  return router;
}
