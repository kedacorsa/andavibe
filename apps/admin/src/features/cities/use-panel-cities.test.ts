import { describe, expect, it } from 'vitest';
import { allPlatformCities } from './use-panel-cities';

describe('allPlatformCities', () => {
  it('follows every page of the platform list, not only the first', async () => {
    const asked: string[] = [];
    const pages: Record<
      string,
      { data: { slug: string; name: string }[]; page: { nextCursor: string | null } }
    > = {
      '/v1/admin/tenants?limit=50': {
        data: [{ slug: 'cali', name: 'Cali' }],
        page: { nextCursor: 'c1' },
      },
      '/v1/admin/tenants?limit=50&cursor=c1': {
        data: [{ slug: 'medellin', name: 'Medellín' }],
        page: { nextCursor: null },
      },
    };

    const cities = await allPlatformCities((path) => {
      asked.push(path);
      const page = pages[path];
      return page ? Promise.resolve(page) : Promise.reject(new Error(path));
    });

    expect(cities.map((city) => city.slug)).toEqual(['cali', 'medellin']);
    expect(asked).toHaveLength(2);
  });

  it('stops at a cursor that never ends', async () => {
    let calls = 0;
    await allPlatformCities(() => {
      calls += 1;
      return Promise.resolve({ data: [], page: { nextCursor: 'again' } });
    });

    expect(calls).toBe(40);
  });
});
