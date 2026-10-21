import type { CategoryKind, Locale } from '@andavibe/shared';

// Approved catalog for development (docs/10-contenido.md).

export interface CatalogEntry {
  slug: string;
  names: Record<Locale, string>;
}

export const PLACE_CATEGORIES: CatalogEntry[] = [
  { slug: 'viewpoint', names: { es: 'Miradores', en: 'Viewpoints' } },
  { slug: 'nature', names: { es: 'Parques y naturaleza', en: 'Parks & nature' } },
  { slug: 'museum', names: { es: 'Museos', en: 'Museums' } },
  { slug: 'heritage', names: { es: 'Patrimonio y arquitectura', en: 'Heritage & architecture' } },
  { slug: 'neighborhood', names: { es: 'Barrios', en: 'Neighborhoods' } },
  { slug: 'street-art', names: { es: 'Arte urbano y esculturas', en: 'Street art & sculptures' } },
  { slug: 'food', names: { es: 'Comida típica', en: 'Local food' } },
  { slug: 'bakery-cafe', names: { es: 'Panaderías y cafés', en: 'Bakeries & cafés' } },
  { slug: 'market', names: { es: 'Plazas de mercado', en: 'Markets' } },
  { slug: 'salsa-nightlife', names: { es: 'Salsa y vida nocturna', en: 'Salsa & nightlife' } },
  { slug: 'river', names: { es: 'Ríos y charcos', en: 'Rivers & swimming holes' } },
];

export const EVENT_CATEGORIES: CatalogEntry[] = [
  { slug: 'music', names: { es: 'Conciertos', en: 'Concerts' } },
  { slug: 'salsa-dance', names: { es: 'Salsa y baile', en: 'Salsa & dance' } },
  { slug: 'theater', names: { es: 'Teatro', en: 'Theater' } },
  { slug: 'exhibition', names: { es: 'Exposiciones', en: 'Exhibitions' } },
  { slug: 'film', names: { es: 'Cine', en: 'Film' } },
  { slug: 'festival', names: { es: 'Festivales y ferias', en: 'Festivals & fairs' } },
  { slug: 'food-event', names: { es: 'Gastronomía', en: 'Food & drink' } },
  { slug: 'outdoors', names: { es: 'Deporte y aire libre', en: 'Sports & outdoors' } },
  { slug: 'family', names: { es: 'Plan familiar', en: 'Family' } },
  { slug: 'workshop', names: { es: 'Charlas y talleres', en: 'Talks & workshops' } },
];

export const CATEGORIES: { kind: CategoryKind; entries: CatalogEntry[] }[] = [
  { kind: 'place', entries: PLACE_CATEGORIES },
  { kind: 'event', entries: EVENT_CATEGORIES },
];

/** Escapadas have no zone: zone_id is nullable. */
export const CALI_ZONES: CatalogEntry[] = [
  { slug: 'north', names: { es: 'Norte', en: 'North' } },
  { slug: 'downtown', names: { es: 'Centro', en: 'Downtown' } },
  { slug: 'west', names: { es: 'Oeste', en: 'West' } },
  { slug: 'south', names: { es: 'Sur', en: 'South' } },
  { slug: 'east', names: { es: 'Oriente', en: 'East' } },
  // Pance, La Buitrera and kilómetro 18.
  { slug: 'rural', names: { es: 'Zona rural', en: 'Rural area' } },
];
