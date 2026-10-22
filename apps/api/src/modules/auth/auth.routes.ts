import {
  forgotPasswordInputSchema,
  loginInputSchema,
  resetPasswordInputSchema,
  verifyEmailInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { createLoginLimits } from '../../lib/login-limits';
import { createLimiter } from '../../lib/rate-limit';
import { csrf } from '../../middleware/csrf';
import { rateLimit } from '../../middleware/rate-limit';
import { session } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import { createAuthController } from './auth.controller';

/** /v1/auth. Every write goes through CSRF, sign-in included (D-030). */
export function authRoutes(deps: AppDeps): Router {
  const controller = createAuthController(
    deps,
    createLoginLimits(deps),
    createLimiter(deps.redis, 'recovery-account', deps.rateLimits.recoveryEmailsByAccount),
  );
  // Recovery and verification: 5 per hour per IP (docs/03-api.md).
  const recovery = rateLimit(createLimiter(deps.redis, 'recovery', deps.rateLimits.recovery));
  const router = Router();
  router.use(session(deps), csrf(deps));
  router.get('/csrf', controller.csrfToken);
  router.post('/login', validate({ body: loginInputSchema }), controller.signIn);
  router.post('/logout', controller.signOut);
  router.post(
    '/password/forgot',
    recovery,
    validate({ body: forgotPasswordInputSchema }),
    controller.forgotPassword,
  );
  router.post(
    '/password/reset',
    recovery,
    validate({ body: resetPasswordInputSchema }),
    controller.resetWithToken,
  );
  router.post(
    '/email/verify',
    recovery,
    validate({ body: verifyEmailInputSchema }),
    controller.confirmEmail,
  );
  return router;
}
