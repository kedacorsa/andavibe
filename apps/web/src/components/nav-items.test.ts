import { describe, expect, it } from 'vitest';
import { DESKTOP_NAV, isCurrent, MOBILE_NAV } from './nav-items';

describe('navigation', () => {
  it('keeps Inicio, Lugares, Mapa and Rutas in the bottom bar, in that order', () => {
    expect(MOBILE_NAV.map((item) => item.key)).toEqual(['home', 'places', 'map', 'routes']);
  });

  it('adds getaways on larger screens', () => {
    expect(DESKTOP_NAV.map((item) => item.key)).toContain('getaways');
  });

  it('marks the section of the current page, and home only on home', () => {
    const [home, places] = MOBILE_NAV;
    if (!home || !places) throw new Error('nav items missing');
    expect(isCurrent(home, '/[city]')).toBe(true);
    expect(isCurrent(home, '/[city]/places/[slug]')).toBe(false);
    expect(isCurrent(places, '/[city]/places/[slug]')).toBe(true);
  });
});
