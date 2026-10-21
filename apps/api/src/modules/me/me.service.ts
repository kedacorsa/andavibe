import { type Me, meOutputSchema } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import { findUserProfile, listUserCities } from './me.repo';

/** The signed-in user and the cities they work in (GET /v1/me). */
export async function getMe(deps: Pick<AppDeps, 'db'>, userId: string): Promise<Me> {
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
    cities,
  });
}

/** Staff sessions are shorter (D-029): superadmins and anyone with a membership. */
export async function isStaff(
  deps: Pick<AppDeps, 'db'>,
  user: { id: string; isSuperadmin: boolean },
) {
  if (user.isSuperadmin) return true;
  const cities = await deps.db.withUser(user.id, (tx) => listUserCities(tx, user.id));
  return cities.length > 0;
}
