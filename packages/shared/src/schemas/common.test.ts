import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PAGE_SIZE,
  localeSchema,
  MAX_PAGE_SIZE,
  paginationSchema,
  slugSchema,
  uuidSchema,
} from './common';

describe('localeSchema', () => {
  it('accepts the supported locales only', () => {
    expect(localeSchema.parse('es')).toBe('es');
    expect(localeSchema.parse('en')).toBe('en');
    expect(localeSchema.safeParse('fr').success).toBe(false);
  });
});

describe('uuidSchema', () => {
  it('accepts a uuid and rejects anything else', () => {
    expect(uuidSchema.safeParse('0f8fad5b-d9cb-469f-a165-70867728950e').success).toBe(true);
    expect(uuidSchema.safeParse('1 OR 1=1').success).toBe(false);
  });
});

describe('slugSchema', () => {
  it.each(['cristo-rey', 'la-ermita', 'ruta-2'])('accepts %s', (slug) => {
    expect(slugSchema.parse(slug)).toBe(slug);
  });

  it.each(['', 'Cristo-Rey', 'cristo rey', '-cristo', 'cristo--rey', 'café', '../etc'])(
    'rejects %j',
    (slug) => {
      expect(slugSchema.safeParse(slug).success).toBe(false);
    },
  );
});

describe('paginationSchema', () => {
  it('uses the default page size when there is no limit', () => {
    expect(paginationSchema.parse({})).toEqual({ limit: DEFAULT_PAGE_SIZE });
  });

  it('reads the limit from a query string value', () => {
    expect(paginationSchema.parse({ limit: '10', cursor: 'abc' })).toEqual({
      limit: 10,
      cursor: 'abc',
    });
  });

  it('lowers a limit above the maximum to the maximum', () => {
    expect(paginationSchema.parse({ limit: '1000' }).limit).toBe(MAX_PAGE_SIZE);
  });

  it.each(['0', '-5', '2.5', 'abc'])('rejects limit=%s', (limit) => {
    expect(paginationSchema.safeParse({ limit }).success).toBe(false);
  });
});
