import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALES } from './locales';

describe('locales', () => {
  it('includes the default locale among the supported ones', () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE);
  });
});
