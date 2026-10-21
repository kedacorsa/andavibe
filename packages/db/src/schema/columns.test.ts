import { describe, expect, it } from 'vitest';
import { parseEwkbPoint } from './columns';

describe('parseEwkbPoint', () => {
  it('reads longitude and latitude from PostGIS EWKB with SRID', () => {
    // SELECT 'SRID=4326;POINT(-76.532 3.4516)'::geography
    const hex = '0101000020E6100000355EBA490C2253C022FDF675E09C0B40';

    expect(parseEwkbPoint(hex)).toEqual({ lng: -76.532, lat: 3.4516 });
  });
});
