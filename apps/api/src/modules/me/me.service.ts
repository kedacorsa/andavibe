import { type Me, type MfaStatus, meOutputSchema } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import { findUserProfile, listUserCities } from './me.repo';

type City = Awaited<ReturnType<typeof listUserCities>>[number];

/** Admin, editor and superadmin sign in with two-factor (D-037). Business and guide do not. */
function needsMfa(isSuperadmin: boolean, cities: City[]): boolean {
  return isSuperadmin || cities.some((city) => city.role === 'admin' || city.role === 'editor');
}

/**
 * What the user can do about two-factor right now. `sessionMfaVerified` comes from the
 * session that asks: the same account is `verify_required` until that session gives a code.
 */
function mfaStatus(needed: boolean, totpEnabled: boolean, sessionMfaVerified: boolean): MfaStatus {
  if (!needed) return 'not_required';
  if (!totpEnabled) return 'setup_required';
  return sessionMfaVerified ? 'verified' : 'verify_required';
}

/** The signed-in user, the cities they work in and their two-factor status (GET /v1/me). */
export async function getMe(
  deps: Pick<AppDeps, 'db'>,
  userId: string,
  sessionMfaVerified: boolean,
): Promise<Me> {
  const profile = await findUserProfile(deps.db.db, userId);
  if (!profile) throw new AppError('unauthenticated');
  const cities = await deps.db.withUser(userId, (tx) => listUserCities(tx, userId));
  return meOutputSchema.parse({
    id: profile.id,
    email: profile.email,
    name: profile.name,
    locale: profile.locale,
    isSuperadmin: profile.isSuperadmin,
    emailVerified: profile.emailVerifiedAt !== null,
    mfa: mfaStatus(
      needsMfa(profile.isSuperadmin, cities),
      profile.totpEnabledAt !== null,
      sessionMfaVerified,
    ),
    cities,
  });
}

/**
 * How a user signs in: staff sessions are shorter (D-029), and admin, editor and superadmin
 * owe a two-factor code (D-037).
 */
export async function accessOf(
  deps: Pick<AppDeps, 'db'>,
  user: { id: string; isSuperadmin: boolean },
): Promise<{ staff: boolean; mfa: boolean }> {
  const cities = await deps.db.withUser(user.id, (tx) => listUserCities(tx, user.id));
  return {
    staff: user.isSuperadmin || cities.length > 0,
    mfa: needsMfa(user.isSuperadmin, cities),
  };
}
