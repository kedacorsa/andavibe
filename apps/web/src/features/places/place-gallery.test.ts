import { describe, expect, it } from 'vitest';
import { sideCell } from './place-gallery';

// The right half is a 2×2 grid: the side photos must fill exactly four cells.
const AREA: Record<string, number> = { 'col-span-2 row-span-2': 4, 'col-span-2': 2, '': 1 };

describe('sideCell', () => {
  it.each([1, 2, 3, 4])('fills the right half with %i side photos', (count) => {
    const cells = Array.from({ length: count }, (_, index) => AREA[sideCell(count, index)] ?? 0);
    expect(cells.reduce((sum, area) => sum + area, 0)).toBe(4);
  });
});
