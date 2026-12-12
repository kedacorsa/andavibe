import type {
  acceptInviteInputSchema,
  forgotPasswordInputSchema,
  googleCallbackQuerySchema,
  googleStartQuerySchema,
  Locale,
  registerInputSchema,
  loginInputSchema,
  resetPasswordInputSchema,
  verifyEmailInputSchema,
  verifyMfaInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import type { BlockingLimit } from '../../lib/blocking-limit';
import { clearCookie, readCookie, setCookie } from '../../lib/cookies';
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
import {
  finishGoogle,
  GOOGLE_STATE_SECONDS,
  googleLanding,
  requireGoogle,
  startGoogle,
  takePendingSignIn,
} from './google.service';
import {
  assertCaptcha,
  assertNeedsVerification,
  register,
  sendVerificationEmail,
} from './signup.service';

export function createAuthController(
  deps: AppDeps,
  limits: LoginLimits,
  recoveryEmailsPerAccount: Limiter,
  mfaLimit: BlockingLimit,
  inviteLimits: InviteLimits,
  verifyEmailsPerAccount: Limiter,
) {
  /** Holds the Google state in this browser, so only it can finish the sign-in (D-078). */
  const oauthCookie = `${deps.config.cookies.session}_oauth`;

  /** Logs a background email that failed; the response has already gone out. */
  const logFailure = (log: typeof deps.logger, what: string) => (error: unknown) => {
    log.error({ reason: error instanceof Error ? error.message : 'unknown' }, what);
  };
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

  /** POST /v1/auth/register: creates the account and signs it in (D-078). */
  const signUp: RequestHandler = async (req, res) => {
    const input = inputOf<typeof registerInputSchema>(res, 'body');
    const { me, session } = await register(deps, input, {
      ip: req.ip ?? 'unknown',
      userAgent: req.get('user-agent'),
      previousSessionId: res.locals.session?.id,
    });
    setCookie(res, deps.config, deps.config.cookies.session, session.token, session.maxAgeSeconds);
    sendData(res, me, 201);
    const log = res.locals.log ?? deps.logger;
    sendVerificationEmail(deps, verifyEmailsPerAccount, log, me.id).catch(
      logFailure(log, 'verification email failed'),
    );
  };

  /** POST /v1/auth/email/resend */
  const resendVerification: RequestHandler = async (_req, res) => {
    const current = res.locals.session;
    if (!current) throw new AppError('unauthenticated');
    await assertNeedsVerification(deps, current.user.id);
    sendData(res, { sent: true }, 202);
    const log = res.locals.log ?? deps.logger;
    sendVerificationEmail(deps, verifyEmailsPerAccount, log, current.user.id).catch(
      logFailure(log, 'verification email failed'),
    );
  };

  /** GET /v1/auth/google: to Google's page, with the state in a cookie. */
  const googleStart: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof googleStartQuerySchema>(res, 'query');
    const { state, url } = await startGoogle(deps, {
      locale: query.locale ?? 'es',
      next: query.next ?? null,
    });
    setCookie(res, deps.config, oauthCookie, state, GOOGLE_STATE_SECONDS);
    res.redirect(303, url);
  };

  /**
   * GET /v1/auth/google/callback: back from Google. It always ends on the web, at the page
   * the visitor came from, or at sign-in with an error.
   */
  const googleCallback: RequestHandler = async (req, res) => {
    requireGoogle(deps);
    const query = inputOf<typeof googleCallbackQuerySchema>(res, 'query');
    const cookieState = readCookie(req, oauthCookie);
    clearCookie(res, deps.config, oauthCookie);
    const pending =
      query.state && cookieState === query.state
        ? await takePendingSignIn(deps, query.state)
        : null;
    const locale: Locale = pending?.locale ?? 'es';
    if (!pending || !query.code || query.error) {
      res.redirect(303, googleLanding(deps, locale, 'failed'));
      return;
    }
    try {
      const session = await finishGoogle(deps, {
        code: query.code,
        pending,
        ip: req.ip ?? 'unknown',
        userAgent: req.get('user-agent'),
        previousSessionId: res.locals.session?.id,
      });
      setCookie(
        res,
        deps.config,
        deps.config.cookies.session,
        session.token,
        session.maxAgeSeconds,
      );
      res.redirect(303, googleLanding(deps, locale, { next: pending.next }));
    } catch (error) {
      (res.locals.log ?? deps.logger).warn(
        { reason: error instanceof Error ? error.message : 'unknown' },
        'google sign-in failed',
      );
      res.redirect(303, googleLanding(deps, locale, 'failed'));
    }
  };

  /** POST /v1/auth/password/forgot: always the same answer, whether the account exists or not. */
  const forgotPassword: RequestHandler = async (req, res) => {
    const { email, locale, captchaToken } = inputOf<typeof forgotPasswordInputSchema>(res, 'body');
    await assertCaptcha(deps, captchaToken, req.ip ?? 'unknown');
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
    signUp,
    resendVerification,
    googleStart,
    googleCallback,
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
