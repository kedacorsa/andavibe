import { describe, expect, it } from 'vitest';
import { distanceMeters, nearest } from './geo';

// La Ermita and the Cristo Rey of Cali, about 4.5 km apart in a straight line.
const ERMITA = { lat: 3.4536, lng: -76.5335 };
const CRISTO_REY = { lat: 3.4357, lng: -76.5655 };

describe('distanceMeters', () => {
  it('is zero for the same point and symmetric', () => {
    expect(distanceMeters(ERMITA, ERMITA)).toBe(0);
    expect(distanceMeters(ERMITA, CRISTO_REY)).toBeCloseTo(distanceMeters(CRISTO_REY, ERMITA), 6);
  });

  it('measures a known distance within 1%', () => {
    expect(distanceMeters(ERMITA, CRISTO_REY)).toBeGreaterThan(4_000);
    expect(distanceMeters(ERMITA, CRISTO_REY)).toBeLessThan(4_100);
  });
});

describe('nearest', () => {
  it('orders by distance and keeps the count asked', () => {
    const items = [
      { id: 'far', ...CRISTO_REY },
      { id: 'here', ...ERMITA },
    ];
    expect(nearest(ERMITA, items, 1).map(({ item }) => item.id)).toEqual(['here']);
    expect(nearest(ERMITA, items, 5)).toHaveLength(2);
  });
});
