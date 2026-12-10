import { describe, expect, it } from 'vitest';
import { MAP_STYLE_URL, MAP_TILES_ORIGIN } from './map';

describe('map style', () => {
  it('loads the OpenFreeMap style over HTTPS from the origin the CSP allows', () => {
    expect(MAP_STYLE_URL).toBe('https://tiles.openfreemap.org/styles/liberty');
    expect(new URL(MAP_STYLE_URL).origin).toBe(MAP_TILES_ORIGIN);
  });
});
