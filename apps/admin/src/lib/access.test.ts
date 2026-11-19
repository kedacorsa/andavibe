import type { Me } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { panelCities, stepFor } from './access';

const ME: Me = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'ana@andavibe.test',
  name: 'Ana',
  locale: 'es',
  isSuperadmin: false,
  emailVerified: true,
  mfa: 'verified',
  cities: [],
};
const ACTIVE = [
  { slug: 'cali', name: 'Cali' },
  { slug: 'medellin', name: 'Medellín' },
];

describe('stepFor', () => {
  it('sends a visitor without a session to the password', () => {
    expect(stepFor(null)).toBe('login');
  });

  it('sends staff to the code until the session passes two-factor', () => {
    expect(stepFor({ ...ME, mfa: 'setup_required' })).toBe('verify');
    expect(stepFor({ ...ME, mfa: 'verify_required' })).toBe('verify');
    expect(stepFor({ ...ME, mfa: 'verified' })).toBe('panel');
  });

  it('keeps an account without a panel role out, even signed in', () => {
    expect(stepFor({ ...ME, mfa: 'not_required' })).toBe('no-access');
  });
});

describe('panelCities', () => {
  it('lists the cities where the user is editor or admin, not business or guide', () => {
    const me: Me = {
      ...ME,
      cities: [
        { slug: 'cali', name: 'Cali', role: 'editor' },
        { slug: 'medellin', name: 'Medellín', role: 'guide' },
        { slug: 'bogota', name: 'Bogotá', role: 'admin' },
      ],
    };

    expect(panelCities(me, ACTIVE)).toEqual([
      { slug: 'cali', name: 'Cali', role: 'editor' },
      { slug: 'bogota', name: 'Bogotá', role: 'admin' },
    ]);
  });

  it('gives the superadmin every active city', () => {
    expect(panelCities({ ...ME, isSuperadmin: true }, ACTIVE)).toEqual([
      { slug: 'cali', name: 'Cali', role: 'superadmin' },
      { slug: 'medellin', name: 'Medellín', role: 'superadmin' },
    ]);
  });
});
