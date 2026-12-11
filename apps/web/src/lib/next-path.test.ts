import { describe, expect, it } from 'vitest';
import { landingOf, returnPathOf, safeNext } from './next-path';

describe('safeNext (D-078)', () => {
  it('keeps pages of the web', () => {
    expect(safeNext('/es/cali/lugares/cristo-rey')).toBe('/es/cali/lugares/cristo-rey');
    expect(safeNext('/en/cali/saved')).toBe('/en/cali/saved');
  });

  it('drops other sites, other languages and anything that is not a path', () => {
    for (const bad of ['https://evil.test', '//evil.test', '/fr/cali', '/es/a?b=1', undefined, 3]) {
      expect(safeNext(bad)).toBeNull();
    }
  });

  it('lands on the home of the locale without a next', () => {
    expect(landingOf(null, 'en')).toBe('/en');
    expect(landingOf('/es/cali', 'es')).toBe('/es/cali');
  });
});

describe('returnPathOf', () => {
  it('comes back to content pages, never to an account screen', () => {
    expect(returnPathOf('/es/cali/lugares/cristo-rey')).toBe('/es/cali/lugares/cristo-rey');
    expect(returnPathOf('/es/ingresar')).toBeNull();
    expect(returnPathOf('/en/signup')).toBeNull();
    expect(returnPathOf('/es/recuperar')).toBeNull();
  });
});
