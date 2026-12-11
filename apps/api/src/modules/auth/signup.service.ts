import { randomBytes } from 'node:crypto';
import type { Locale, Me, RegisterInput } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import type { Logger } from '../../lib/logger';
import { sendInBackground } from '../../lib/mailer';
import { message } from '../../lib/messages';
import { hashPassword } from '../../lib/password';
import { type Limiter, retryAfterSeconds } from '../../lib/rate-limit';
import { createSession, deleteSession, hashToken, type NewSession } from '../../lib/sessions';
import { getMe } from '../me/me.service';
import { findVerificationTarget, insertUser, replaceAuthToken } from './auth.repo';

/** The verification link lives a day and works once (D-029). */
export const VERIFY_TOKEN_HOURS = 24;

export interface SignupContext {
  ip: string;
  userAgent?: string;
  previousSessionId?: string;
}

/** 400 on `body.captchaToken` when the captcha is missing or refused (D-081). */
export async function assertCaptcha(
  deps: Pick<AppDeps, 'captcha'>,
  token: string,
  ip: string,
): Promise<void> {
  if (!(await deps.captcha.verify(token, ip))) {
    throw new AppError('validation_failed', 'El captcha no es válido', [
      { path: 'body.captchaToken', code: 'invalid_captcha' },
    ]);
  }
}

/** True if the limiter lets one more through; a refusal is not an error here. */
async function allowed(limiter: Limiter, key: string): Promise<boolean> {
  return limiter.consume(key).then(
    () => true,
    (rejection: unknown) => {
      if (retryAfterSeconds(rejection) === null) throw rejection;
      return false;
    },
  );
}

/**
 * Sends a new verification link, if the account still needs one and has not had 3 this hour.
 * The caller has already answered, so the response is the same either way.
 */
export async function sendVerificationEmail(
  deps: Pick<AppDeps, 'db' | 'mailer' | 'config'>,
  emailsPerAccount: Limiter,
  logger: Logger,
  userId: string,
): Promise<void> {
  if (!(await allowed(emailsPerAccount, userId))) return;
  const target = await findVerificationTarget(deps.db.db, userId);
  if (!target || target.emailVerifiedAt) return;
  const token = randomBytes(32).toString('base64url');
  await replaceAuthToken(deps.db.db, {
    userId,
    kind: 'email_verify',
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + VERIFY_TOKEN_HOURS * 60 * 60 * 1000),
  });
  const locale = target.locale as Locale;
  const segment = locale === 'es' ? 'verificar' : 'verify';
  const { subject, text } = message(locale, 'emailVerify', {
    name: target.name,
    hours: String(VERIFY_TOKEN_HOURS),
    link: `${deps.config.webUrl}/${locale}/${segment}?token=${token}`,
  });
  sendInBackground(deps.mailer, logger, { to: target.email, subject, text });
}

/**
 * Creates a public account and opens its session right away: saving does not wait for the
 * email to be confirmed (D-078). The captcha is checked before anything else.
 */
export async function register(
  deps: Pick<AppDeps, 'db' | 'captcha'>,
  input: RegisterInput,
  context: SignupContext,
): Promise<{ me: Me; session: NewSession }> {
  await assertCaptcha(deps, input.captchaToken, context.ip);
  const created = await insertUser(deps.db.db, {
    email: input.email,
    name: input.name,
    locale: input.locale,
    passwordHash: await hashPassword(input.password),
    emailVerified: false,
  });
  if (!created) {
    throw new AppError('conflict', 'Ya hay una cuenta con ese correo', [
      { path: 'body.email', code: 'email_taken' },
    ]);
  }
  if (context.previousSessionId) await deleteSession(deps.db.db, context.previousSessionId);
  const session = await createSession(deps.db.db, {
    userId: created.id,
    staff: false,
    ip: context.ip,
    userAgent: context.userAgent,
  });
  return { me: await getMe(deps, created.id, false), session };
}

/** POST /v1/auth/email/resend: 409 if there is nothing left to verify. */
export async function assertNeedsVerification(
  deps: Pick<AppDeps, 'db'>,
  userId: string,
): Promise<void> {
  const target = await findVerificationTarget(deps.db.db, userId);
  if (!target) throw new AppError('unauthenticated');
  if (target.emailVerifiedAt) throw new AppError('conflict', 'El correo ya está verificado');
}
