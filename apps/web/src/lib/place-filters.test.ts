import { describe, expect, it } from 'vitest';
import { filtersQuery, hasFilters, parsePlaceFilters } from './place-filters';

describe('parsePlaceFilters', () => {
  it('reads the filters of the address', () => {
    expect(
      parsePlaceFilters({
        category: 'museums',
        zone: 'oeste',
        free: '1',
        iconic: '1',
        cursor: 'abc',
      }),
    ).toEqual({ category: 'museums', zone: 'oeste', free: true, iconic: true, cursor: 'abc' });
  });

  it('drops values that are not valid, instead of failing', () => {
    expect(
      parsePlaceFilters({
        category: '<script>',
        zone: 'Oeste',
        free: 'yes',
        iconic: ['0', '1'],
        cursor: 'x'.repeat(501),
      }),
    ).toEqual({});
  });

  it('takes the first of repeated values', () => {
    expect(parsePlaceFilters({ zone: ['centro', 'oeste'] })).toEqual({ zone: 'centro' });
  });
});

describe('hasFilters and filtersQuery', () => {
  it('ignore the cursor when telling whether the list is filtered', () => {
    expect(hasFilters({ cursor: 'abc' })).toBe(false);
    expect(hasFilters({ free: true })).toBe(true);
  });

  it('write the filters back as the address writes them', () => {
    expect(filtersQuery({ category: 'museums', free: true })).toEqual({
      category: 'museums',
      free: '1',
    });
  });
});
