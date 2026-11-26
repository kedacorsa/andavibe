import { randomBytes } from 'node:crypto';
import type { Locale, LoginInput, Me, MfaSetup } from '@andavibe/shared';
import { openSecret, sealSecret } from '@andavibe/shared/secret-box';
import { base32Encode, otpauthUri, verifyTotp } from '@andavibe/shared/totp';
import type { AppDeps } from '../../app';
import { type BlockingLimit, throwIfWaiting } from '../../lib/blocking-limit';
import type { SessionContext, SessionUser } from '../../lib/context';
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
import { accessOf, getMe } from '../me/me.service';
import {
  acceptTotpStep,
  completeInvitedAccount,
  consumeAuthToken,
  findMfaState,
  findUserByEmail,
  markEmailVerified,
  replaceAuthToken,
  saveTotpSecret,
  setPasswordHash,
  tokenProblem,
} from './auth.repo';

// Token lifetimes from D-029.
export const RESET_TOKEN_MINUTES = 60;
/** Shown by the authenticator app next to the code. */
const TOTP_ISSUER = 'AndaVibe';
/** 160 bits, the size RFC 4226 recommends for SHA-1. */
const TOTP_SECRET_BYTES = 20;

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
 * Admin, editor and superadmin get a 10-minute session that stays out of the panel until
 * it passes two-factor (D-037).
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
  const access = await accessOf(deps, user);
  const session = await createSession(deps.db.db, {
    userId: user.id,
    staff: access.staff,
    mfa: access.mfa ? 'pending' : undefined,
    ip: context.ip,
    userAgent: context.userAgent,
  });
  return { me: await getMe(deps, user.id, false), session };
}

/** Two-factor is only for accounts that need it; anyone else gets 403. */
async function assertNeedsMfa(deps: Pick<AppDeps, 'db'>, user: SessionUser): Promise<void> {
  if (!(await accessOf(deps, user)).mfa) throw new AppError('forbidden');
}

/** Creates a new, unconfirmed secret for an account without two-factor active (D-037). */
export async function setupMfa(
  deps: Pick<AppDeps, 'db' | 'config'>,
  user: SessionUser,
): Promise<MfaSetup> {
  await assertNeedsMfa(deps, user);
  const state = await findMfaState(deps.db.db, user.id);
  if (!state) throw new AppError('unauthenticated');
  const secret = randomBytes(TOTP_SECRET_BYTES);
  const saved = await saveTotpSecret(
    deps.db.db,
    user.id,
    sealSecret(secret, deps.config.totpKey, user.id),
  );
  if (!saved) throw new AppError('conflict', 'El doble factor ya está activo');
  const encoded = base32Encode(secret);
  return {
    secret: encoded,
    otpauthUri: otpauthUri({ issuer: TOTP_ISSUER, account: state.email, secret: encoded }),
  };
}

/**
 * Checks a code and, if it is right, turns two-factor on and replaces the session with a
 * verified one under a new token, so a token taken before this step never reaches the panel.
 */
export async function verifyMfa(
  deps: Pick<AppDeps, 'db' | 'config'>,
  limit: BlockingLimit,
  current: SessionContext,
  code: string,
  context: Omit<LoginContext, 'previousSessionId'>,
): Promise<{ me: Me; session: NewSession }> {
  const user = current.user;
  await assertNeedsMfa(deps, user);
  throwIfWaiting(await limit.wait(user.id));
  const state = await findMfaState(deps.db.db, user.id);
  if (!state?.totpSecretEnc) {
    throw new AppError('conflict', 'Primero hay que configurar el doble factor');
  }
  const secret = openSecret(state.totpSecretEnc, deps.config.totpKey, user.id);
  const step = verifyTotp(secret, code, { lastStep: state.totpLastStep });
  if (step === null || !(await acceptTotpStep(deps.db.db, user.id, step))) {
    await limit.fail(user.id);
    throw new AppError('validation_failed', 'El código no es válido', [
      { path: 'body.code', code: 'invalid_code' },
    ]);
  }
  await limit.clear(user.id);
  await deleteSession(deps.db.db, current.id);
  const session = await createSession(deps.db.db, {
    userId: user.id,
    staff: true,
    mfa: 'verified',
    ip: context.ip,
    userAgent: context.userAgent,
  });
  return { me: await getMe(deps, user.id, true), session };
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

/**
 * Accepts an invitation to a city team with its one-use token: sets name and password and
 * verifies the email, since the link arrived there (D-054). Two-factor comes at sign-in.
 */
export interface InviteLimits {
  /** Tries per link: a link is counted on its own, so a wrong one never blocks it. */
  byToken: Limiter;
  /** Wrong links per IP: only failures count, against someone guessing tokens. */
  failuresByIp: Limiter;
}

/** Throws 429 with the seconds to wait when the limiter refuses. */
function rateLimited(rejection: unknown): never {
  const retryAfter = retryAfterSeconds(rejection);
  if (retryAfter === null) throw rejection;
  const error = new AppError('rate_limited');
  error.retryAfterSeconds = retryAfter;
  throw error;
}

export async function acceptInvite(
  deps: Pick<AppDeps, 'db'>,
  limits: InviteLimits,
  ip: string,
  input: { token: string; name: string; password: string },
): Promise<void> {
  // An IP with too many wrong links waits; a correct link from it still had its turns.
  const failures = await limits.failuresByIp.get(ip);
  if (failures && failures.consumedPoints >= limits.failuresByIp.points) {
    rateLimited(failures);
  }
  const tokenHash = hashToken(input.token);
  await limits.byToken.consume(tokenHash).catch(rateLimited);
  const userId = await consumeAuthToken(deps.db.db, tokenHash, 'invite');
  if (!userId) {
    const problem = await tokenProblem(deps.db.db, tokenHash, 'invite');
    if (problem === 'invalid_token') await limits.failuresByIp.consume(ip).catch(() => undefined);
    throw new AppError('validation_failed', 'El enlace no sirve', [
      { path: 'body.token', code: problem },
    ]);
  }
  await completeInvitedAccount(deps.db.db, userId, {
    name: input.name,
    passwordHash: await hashPassword(input.password),
  });
  await deleteUserSessions(deps.db.db, userId);
}

/** Confirms the email with a one-use token. Tokens are created at sign-up (sprint 5). */
export async function verifyEmail(deps: Pick<AppDeps, 'db'>, token: string): Promise<void> {
  const userId = await consumeAuthToken(deps.db.db, hashToken(token), 'email_verify');
  if (!userId) throw INVALID_TOKEN();
  await markEmailVerified(deps.db.db, userId);
}
