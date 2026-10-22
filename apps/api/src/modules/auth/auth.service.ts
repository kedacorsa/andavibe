import { randomBytes } from 'node:crypto';
import type { Locale, LoginInput, Me } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import type { Logger } from '../../lib/logger';
import type { LoginLimits } from '../../lib/login-limits';
import { type Limiter, retryAfterSeconds } from '../../lib/rate-limit';
import { sendInBackground } from '../../lib/mailer';
import { message } from '../../lib/messages';
import { hashPassword, verifyPassword } from '../../lib/password';
import {
  createSession,
  deleteSession,
  deleteUserSessions,
  hashToken,
  type NewSession,
} from '../../lib/sessions';
import { getMe, isStaff } from '../me/me.service';
import {
  consumeAuthToken,
  findUserByEmail,
  markEmailVerified,
  replaceAuthToken,
  setPasswordHash,
} from './auth.repo';

// Token lifetimes from D-029.
export const RESET_TOKEN_MINUTES = 60;

const INVALID_TOKEN = () =>
  new AppError('validation_failed', 'El enlace no es válido o ya venció', [
    { path: 'body.token', code: 'invalid_token' },
  ]);

export interface LoginContext {
  ip: string;
  userAgent?: string;
  /** A session the browser already had; it is replaced on sign-in. */
  previousSessionId?: string;
}

/**
 * Checks the password and opens a session. Wrong email, wrong password and disabled
 * account all answer the same 401, after the same amount of work (control 11).
 */
export async function login(
  deps: Pick<AppDeps, 'db'>,
  limits: LoginLimits,
  input: LoginInput,
  context: LoginContext,
): Promise<{ me: Me; session: NewSession }> {
  await limits.assertAllowed(context.ip, input.email);
  const user = await findUserByEmail(deps.db.db, input.email);
  const passwordOk = await verifyPassword(user?.passwordHash ?? null, input.password);
  if (!user || !passwordOk || user.status !== 'active') {
    await limits.recordFailure(context.ip, input.email);
    throw new AppError('unauthenticated', 'Correo o contraseña incorrectos');
  }
  await limits.recordSuccess(context.ip, input.email);

  if (context.previousSessionId) await deleteSession(deps.db.db, context.previousSessionId);
  const session = await createSession(deps.db.db, {
    userId: user.id,
    staff: await isStaff(deps, user),
    ip: context.ip,
    userAgent: context.userAgent,
  });
  return { me: await getMe(deps, user.id), session };
}

export async function logout(deps: Pick<AppDeps, 'db'>, sessionId: string): Promise<void> {
  await deleteSession(deps.db.db, sessionId);
}

function newToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}

/**
 * Sends the reset link if the account exists. The caller answers before this runs, so the
 * response is the same, and takes the same time, whether the account exists or not.
 */
export async function sendPasswordReset(
  deps: Pick<AppDeps, 'db' | 'mailer' | 'config'>,
  emailsPerAccount: Limiter,
  logger: Logger,
  email: string,
  requestedLocale: Locale | undefined,
): Promise<void> {
  // At most 3 recovery emails per hour to one account (D-034). Past it, nothing is sent;
  // the caller has already answered the same 202.
  const allowed = await emailsPerAccount.consume(email).then(
    () => true,
    (rejection: unknown) => {
      if (retryAfterSeconds(rejection) === null) throw rejection;
      return false;
    },
  );
  if (!allowed) return;
  const user = await findUserByEmail(deps.db.db, email);
  if (!user || user.status !== 'active') return;
  const { token, tokenHash } = newToken();
  await replaceAuthToken(deps.db.db, {
    userId: user.id,
    kind: 'password_reset',
    tokenHash,
    expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000),
  });
  const locale = requestedLocale ?? (user.locale as Locale);
  const segment = locale === 'es' ? 'recuperar' : 'reset';
  const link = `${deps.config.webUrl}/${locale}/${segment}?token=${token}`;
  const { subject, text } = message(locale, 'passwordReset', {
    name: user.name,
    minutes: String(RESET_TOKEN_MINUTES),
    link,
  });
  sendInBackground(deps.mailer, logger, { to: email, subject, text });
}

/** Sets a new password with a one-use token and closes every session of the user (D-029). */
export async function resetPassword(
  deps: Pick<AppDeps, 'db'>,
  token: string,
  password: string,
): Promise<void> {
  const userId = await consumeAuthToken(deps.db.db, hashToken(token), 'password_reset');
  if (!userId) throw INVALID_TOKEN();
  await setPasswordHash(deps.db.db, userId, await hashPassword(password));
  await deleteUserSessions(deps.db.db, userId);
}

/** Confirms the email with a one-use token. Tokens are created at sign-up (sprint 5). */
export async function verifyEmail(deps: Pick<AppDeps, 'db'>, token: string): Promise<void> {
  const userId = await consumeAuthToken(deps.db.db, hashToken(token), 'email_verify');
  if (!userId) throw INVALID_TOKEN();
  await markEmailVerified(deps.db.db, userId);
}
