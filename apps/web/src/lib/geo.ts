export interface Point {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6_371_000;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Distance over the Earth's surface, in meters (haversine). */
export function distanceMeters(a: Point, b: Point): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** The `count` items closest to `from`, each with its distance. */
export function nearest<T extends Point>(from: Point, items: T[], count: number) {
  return items
    .map((item) => ({ item, meters: distanceMeters(from, item) }))
    .sort((a, b) => a.meters - b.meters)
    .slice(0, count);
}
