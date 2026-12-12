import { describe, expect, it } from 'vitest';
import { listAddress, listSegment, parseListSegment } from './list-address';

const at = (path: string) => listAddress(new URL(path, 'http://localhost:3000'));

describe('listAddress', () => {
  it('moves a filtered list to its own page, whatever the order of the query', () => {
    const address = '/es/cali/places/list/zone%3Doeste%26free%3D1';
    expect(at('/es/cali/places?zone=oeste&free=1')).toBe(address);
    expect(at('/es/cali/places?free=1&category=&zone=oeste&utm_source=x')).toBe(address);
  });

  it('keeps the plain page without filters, or with a query that is not one', () => {
    expect(at('/es/cali/places')).toBeNull();
    expect(at('/es/cali/places?category=&zone=')).toBeNull();
    expect(at('/es/cali/places?utm_source=instagram&_rsc=abc')).toBeNull();
  });

  it('only takes the cursor for routes and getaways', () => {
    expect(at('/en/cali/routes?cursor=abc&zone=oeste')).toBe('/en/cali/routes/list/cursor%3Dabc');
    expect(at('/en/cali/getaways?free=1')).toBeNull();
  });

  it('leaves every other page alone', () => {
    expect(at('/es/cali/places/la-ermita?free=1')).toBeNull();
    expect(at('/es/cali/search?q=gato&cursor=abc')).toBeNull();
    expect(at('/es/cali?free=1')).toBeNull();
  });
});

describe('parseListSegment', () => {
  it('reads back what the proxy wrote', () => {
    const filters = { category: 'museum', zone: 'oeste', free: true, cursor: 'WyJhIl0' } as const;
    expect(parseListSegment(listSegment(filters))).toEqual(filters);
  });

  it('refuses any other way of writing it, so a list has one page', () => {
    for (const segment of ['free%3D1%26zone%3Doeste', 'x%3D1', 'zone%3D%3Cb%3E', '%', 'list']) {
      expect(parseListSegment(segment)).toBeNull();
    }
  });
});
