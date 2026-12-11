import { RESERVED_CITY_SLUGS } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { routing } from './i18n/routing';

// D-044: the city is the segment after the locale, so a fixed page at that level hides any city
// with the same slug. Every such segment, in every language, must be a reserved slug.
function fixedSegments(): string[] {
  return Object.entries(routing.pathnames).flatMap(([key, value]) => {
    if (key === '/' || key.startsWith('/[city]')) return [];
    const paths = typeof value === 'string' ? [value] : Object.values(value);
    return [key, ...paths].map((path) => path.split('/')[1] ?? '');
  });
}

describe('fixed pages of the web', () => {
  it('are all reserved city slugs', () => {
    const reserved: readonly string[] = RESERVED_CITY_SLUGS;
    const missing = [...new Set(fixedSegments())].filter((segment) => !reserved.includes(segment));
    expect(
      missing,
      'add these to RESERVED_CITY_SLUGS in packages/shared and to the create_tenant function',
    ).toEqual([]);
  });

  it('finds the pages that exist today, so the check is not empty', () => {
    expect(fixedSegments()).toEqual(expect.arrayContaining(['login', 'ingresar', 'privacidad']));
  });
});
