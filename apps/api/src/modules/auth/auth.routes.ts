import {
  acceptInviteInputSchema,
  emptyBodySchema,
  forgotPasswordInputSchema,
  googleCallbackQuerySchema,
  googleStartQuerySchema,
  loginInputSchema,
  registerInputSchema,
  resetPasswordInputSchema,
  verifyEmailInputSchema,
  verifyMfaInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { createBlockingLimit } from '../../lib/blocking-limit';
import { createLoginLimits } from '../../lib/login-limits';
import { createLimiter } from '../../lib/rate-limit';
import { csrf } from '../../middleware/csrf';
import { rateLimit } from '../../middleware/rate-limit';
import { requireSession, session } from '../../middleware/session';
import { validate } from '../../middleware/validate';
import { createAuthController } from './auth.controller';

/** /v1/auth. Every write goes through CSRF, sign-in included (D-030). */
export function authRoutes(deps: AppDeps): Router {
  const controller = createAuthController(
    deps,
    createLoginLimits(deps),
    createLimiter(deps.redis, 'recovery-account', deps.rateLimits.recoveryEmailsByAccount),
    // 5 wrong codes per 15 minutes per account, with a growing wait (D-037).
    createBlockingLimit(deps, 'mfa-account', deps.rateLimits.mfaByAccount, { grows: true }),
    {
      byToken: createLimiter(deps.redis, 'invite-token', deps.rateLimits.inviteByToken),
      failuresByIp: createLimiter(deps.redis, 'invite-ip', deps.rateLimits.inviteFailuresByIp),
    },
    createLimiter(deps.redis, 'verify-account', deps.rateLimits.verifyEmailsByAccount),
  );
  // Sign-up: 5 per hour per IP, apart from recovery (D-078).
  const registerLimit = rateLimit(createLimiter(deps.redis, 'register', deps.rateLimits.register));
  // Recovery and verification: 5 per hour per IP (docs/03-api.md).
  const recovery = rateLimit(createLimiter(deps.redis, 'recovery', deps.rateLimits.recovery));
  const router = Router();
  router.use(session(deps), csrf(deps));
  router.get('/csrf', controller.csrfToken);
  router.post('/login', validate({ body: loginInputSchema }), controller.signIn);
  router.post(
    '/register',
    registerLimit,
    validate({ body: registerInputSchema }),
    controller.signUp,
  );
  router.get('/google', validate({ query: googleStartQuerySchema }), controller.googleStart);
  router.get(
    '/google/callback',
    validate({ query: googleCallbackQuerySchema }),
    controller.googleCallback,
  );
  // Writes without a body still have a schema: an empty, strict one (control 14).
  const noBody = validate({ body: emptyBodySchema });
  router.post('/logout', noBody, controller.signOut);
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
  // A malformed link answers 400 before any limit; limits count per link, then per IP (D-059).
  router.post(
    '/invite/accept',
    validate({ body: acceptInviteInputSchema }),
    controller.acceptInvitation,
  );
  router.post(
    '/email/verify',
    recovery,
    validate({ body: verifyEmailInputSchema }),
    controller.confirmEmail,
  );
  router.post('/email/resend', requireSession, recovery, noBody, controller.resendVerification);
  router.post('/2fa/setup', requireSession, noBody, controller.startMfa);
  router.post(
    '/2fa/verify',
    requireSession,
    validate({ body: verifyMfaInputSchema }),
    controller.confirmMfa,
  );
  return router;
}
