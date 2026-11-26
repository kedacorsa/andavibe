import type { Me, StaffRole } from '@andavibe/shared';

// What the panel shows to whom. This only decides which screen to draw: the API checks
// session, two-factor, city and role on every request (docs/05-permisos.md).

export type Step = 'login' | 'verify' | 'panel' | 'no-access';

export interface PanelCity {
  slug: string;
  name: string;
  role: StaffRole;
}

/** Where a visitor stands on the way in: password, two-factor code, or inside. */
export function stepFor(me: Me | null): Step {
  if (!me) return 'login';
  if (me.mfa === 'setup_required' || me.mfa === 'verify_required') return 'verify';
  return me.mfa === 'verified' ? 'panel' : 'no-access';
}

/**
 * The cities a user can open in the panel. The superadmin acts in every city, also those
 * still in draft (D-050); anyone else, where they are editor or admin. Business and guide
 * have no panel yet.
 */
export function panelCities(me: Me, allCities: { slug: string; name: string }[]): PanelCity[] {
  if (me.isSuperadmin) {
    return allCities.map((city) => ({ slug: city.slug, name: city.name, role: 'superadmin' }));
  }
  return me.cities.flatMap((city) =>
    city.role === 'admin' || city.role === 'editor'
      ? [{ slug: city.slug, name: city.name, role: city.role }]
      : [],
  );
}
