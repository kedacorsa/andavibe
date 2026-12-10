export type MapLayer = 'place' | 'getaway';

/** One point of the city map, with its page address already in the visitor's language. */
export interface MapPin {
  slug: string;
  name: string;
  layer: MapLayer;
  lat: number;
  lng: number;
  href: string;
}

export const MAP_LAYERS: MapLayer[] = ['place', 'getaway'];
