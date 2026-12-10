// Map tiles for web and admin (D-065): MapLibre GL JS with the Liberty style of OpenFreeMap.
// No token and no account. MapLibre shows the attribution of the style on every map:
// OpenFreeMap, © OpenMapTiles and data from OpenStreetMap. It must never be hidden.

/** Origin the browser talks to for the style, tiles, fonts and sprites. The CSP allows it. */
export const MAP_TILES_ORIGIN = 'https://tiles.openfreemap.org';

/** The map style. Switching provider means changing only this URL (and the origin above). */
export const MAP_STYLE_URL = `${MAP_TILES_ORIGIN}/styles/liberty`;
