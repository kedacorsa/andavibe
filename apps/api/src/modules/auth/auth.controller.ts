import type {
  acceptInviteInputSchema,
  forgotPasswordInputSchema,
  loginInputSchema,
  resetPasswordInputSchema,
  verifyEmailInputSchema,
  verifyMfaInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import type { BlockingLimit } from '../../lib/blocking-limit';
import { clearCookie, setCookie } from '../../lib/cookies';
import { issueCsrfToken } from '../../lib/csrf';
import { AppError } from '../../lib/errors';
import type { LoginLimits } from '../../lib/login-limits';
import type { Limiter } from '../../lib/rate-limit';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import {
  login,
  logout,
  acceptInvite,
  type InviteLimits,
  resetPassword,
  sendPasswordReset,
  setupMfa,
  verifyEmail,
  verifyMfa,
} from './auth.service';

export function createAuthController(
  deps: AppDeps,
  limits: LoginLimits,
  recoveryEmailsPerAccount: Limiter,
  mfaLimit: BlockingLimit,
  inviteLimits: InviteLimits,
) {
  /** GET /v1/auth/csrf: sets the CSRF cookie if needed and returns the token for writes. */
  const csrfToken: RequestHandler = (req, res) => {
    sendData(res, { csrfToken: issueCsrfToken(req, res, deps.config) });
  };

  /** POST /v1/auth/login */
  const signIn: RequestHandler = async (req, res) => {
    const input = inputOf<typeof loginInputSchema>(res, 'body');
    const { me, session } = await login(deps, limits, input, {
      ip: req.ip ?? 'unknown',
      userAgent: req.get('user-agent'),
      previousSessionId: res.locals.session?.id,
    });
    setCookie(res, deps.config, deps.config.cookies.session, session.token, session.maxAgeSeconds);
    sendData(res, me);
  };

  /** POST /v1/auth/logout */
  const signOut: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    await logout(deps, current.id);
    clearCookie(res, deps.config, deps.config.cookies.session);
    res.status(204).end();
  };

  /** POST /v1/auth/password/forgot: always the same answer, whether the account exists or not. */
  const forgotPassword: RequestHandler = (_req, res) => {
    const { email, locale } = inputOf<typeof forgotPasswordInputSchema>(res, 'body');
    const log = res.locals.log ?? deps.logger;
    sendData(res, { sent: true }, 202);
    sendPasswordReset(deps, recoveryEmailsPerAccount, log, email, locale).catch(
      (error: unknown) => {
        log.error(
          { reason: error instanceof Error ? error.message : 'unknown' },
          'password reset failed',
        );
      },
    );
  };

  /** POST /v1/auth/password/reset */
  const resetWithToken: RequestHandler = async (_req, res) => {
    const { token, password } = inputOf<typeof resetPasswordInputSchema>(res, 'body');
    await resetPassword(deps, token, password);
    res.status(204).end();
  };

  /** POST /v1/auth/invite/accept */
  const acceptInvitation: RequestHandler = async (req, res) => {
    await acceptInvite(
      deps,
      inviteLimits,
      req.ip ?? 'unknown',
      inputOf<typeof acceptInviteInputSchema>(res, 'body'),
    );
    res.status(204).end();
  };

  /** POST /v1/auth/email/verify */
  const confirmEmail: RequestHandler = async (_req, res) => {
    const { token } = inputOf<typeof verifyEmailInputSchema>(res, 'body');
    await verifyEmail(deps, token);
    res.status(204).end();
  };

  /** POST /v1/auth/2fa/setup */
  const startMfa: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    sendData(res, await setupMfa(deps, current.user));
  };

  /** POST /v1/auth/2fa/verify: a right code replaces the session with a verified one. */
  const confirmMfa: RequestHandler = async (req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    const { code } = inputOf<typeof verifyMfaInputSchema>(res, 'body');
    const { me, session } = await verifyMfa(deps, mfaLimit, current, code, {
      ip: req.ip ?? 'unknown',
      userAgent: req.get('user-agent'),
    });
    setCookie(res, deps.config, deps.config.cookies.session, session.token, session.maxAgeSeconds);
    sendData(res, me);
  };

  return {
    csrfToken,
    signIn,
    signOut,
    forgotPassword,
    resetWithToken,
    acceptInvitation,
    confirmEmail,
    startMfa,
    confirmMfa,
  };
}
