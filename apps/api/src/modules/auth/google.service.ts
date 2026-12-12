import { createHash, randomBytes } from 'node:crypto';
import type { Locale } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import type { GoogleOAuth, GoogleProfile } from '../../lib/google';
import { createSession, deleteSession, type NewSession } from '../../lib/sessions';
import { accessOf } from '../me/me.service';
import {
  findUserByEmail,
  findUserByOAuth,
  insertUser,
  linkOAuthAccount,
  markEmailVerified,
} from './auth.repo';

/** The state of a sign-in lives 10 minutes and works once (docs/03-api.md, D-078). */
export const GOOGLE_STATE_SECONDS = 10 * 60;
const PROVIDER = 'google';
const stateKey = (state: string) => `oauth:google:${state}`;

interface PendingSignIn {
  codeVerifier: string;
  locale: Locale;
  next: string | null;
}

/** Where Google sends the visitor back: the API's own callback. */
export function googleRedirectUri(deps: Pick<AppDeps, 'config'>): string {
  return new URL('/v1/auth/google/callback', deps.config.apiUrl).href;
}

/** The Google client, or 404 when none is configured (local work without one). */
export function requireGoogle(deps: Pick<AppDeps, 'google'>): GoogleOAuth {
  if (!deps.google) throw new AppError('not_found');
  return deps.google;
}

/**
 * Starts a sign-in: a random state and a PKCE verifier saved in Redis, and the address of
 * Google's page. The caller puts the state in a cookie so only this browser can finish it.
 */
export async function startGoogle(
  deps: Pick<AppDeps, 'google' | 'redis' | 'config'>,
  input: { locale: Locale; next: string | null },
): Promise<{ state: string; url: string }> {
  const google = requireGoogle(deps);
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const pending: PendingSignIn = { codeVerifier, locale: input.locale, next: input.next };
  await deps.redis.set(stateKey(state), JSON.stringify(pending), 'EX', GOOGLE_STATE_SECONDS);
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  return {
    state,
    url: google.authorizeUrl({ state, codeChallenge, redirectUri: googleRedirectUri(deps) }),
  };
}

/** Takes the pending sign-in of a state, once: a second try with the same state finds nothing. */
export async function takePendingSignIn(
  deps: Pick<AppDeps, 'redis'>,
  state: string,
): Promise<PendingSignIn | null> {
  const raw = await deps.redis.getdel(stateKey(state));
  return raw ? (JSON.parse(raw) as PendingSignIn) : null;
}

/**
 * The account of a Google profile: the linked one, else the one with the same email (now
 * linked and verified), else a new one. Only emails Google has verified are accepted, so
 * nobody takes over an account with an address they do not own (D-078).
 */
async function accountFor(
  deps: Pick<AppDeps, 'db'>,
  profile: GoogleProfile,
  locale: Locale,
): Promise<{ id: string; isSuperadmin: boolean; status: string }> {
  if (!profile.emailVerified)
    throw new AppError('unauthenticated', 'Correo de Google sin verificar');
  const linked = await findUserByOAuth(deps.db.db, PROVIDER, profile.subject);
  if (linked) return linked;

  const existing = await findUserByEmail(deps.db.db, profile.email);
  if (existing) {
    await linkOAuthAccount(deps.db.db, {
      userId: existing.id,
      provider: PROVIDER,
      providerUserId: profile.subject,
    });
    await markEmailVerified(deps.db.db, existing.id);
    return existing;
  }

  const created = await insertUser(deps.db.db, {
    email: profile.email,
    name: profile.name.slice(0, 100),
    locale,
    passwordHash: null,
    emailVerified: true,
  });
  // Someone signed up with this email in between: start over with their account.
  if (!created) return accountFor(deps, profile, locale);
  await linkOAuthAccount(deps.db.db, {
    userId: created.id,
    provider: PROVIDER,
    providerUserId: profile.subject,
  });
  return { id: created.id, isSuperadmin: false, status: 'active' };
}

/** Finishes a sign-in with Google's code and opens a session, as a password sign-in would. */
export async function finishGoogle(
  deps: Pick<AppDeps, 'google' | 'db' | 'config'>,
  input: {
    code: string;
    pending: PendingSignIn;
    ip: string;
    userAgent?: string;
    previousSessionId?: string;
  },
): Promise<NewSession> {
  const google = requireGoogle(deps);
  const profile = await google.exchange({
    code: input.code,
    codeVerifier: input.pending.codeVerifier,
    redirectUri: googleRedirectUri(deps),
  });
  const user = await accountFor(deps, profile, input.pending.locale);
  if (user.status !== 'active') throw new AppError('unauthenticated', 'Cuenta deshabilitada');

  if (input.previousSessionId) await deleteSession(deps.db.db, input.previousSessionId);
  const access = await accessOf(deps, user);
  return createSession(deps.db.db, {
    userId: user.id,
    staff: access.staff,
    mfa: access.mfa ? 'pending' : undefined,
    ip: input.ip,
    userAgent: input.userAgent,
  });
}

/** Web addresses the flow ends at: the page to go back to, or sign-in with an error. */
export function googleLanding(
  deps: Pick<AppDeps, 'config'>,
  locale: Locale,
  outcome: { next: string | null } | 'failed',
): string {
  if (outcome === 'failed') {
    const segment = locale === 'es' ? 'ingresar' : 'login';
    return `${deps.config.webUrl}/${locale}/${segment}?error=google`;
  }
  return `${deps.config.webUrl}${outcome.next ?? `/${locale}`}`;
}
