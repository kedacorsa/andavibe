import type { Locale } from '@andavibe/shared';
import type { Point } from '../../src/schema/columns';

export const CALI = {
  slug: 'cali',
  name: 'Cali',
  status: 'active',
  timezone: 'America/Bogota',
  center: { lng: -76.532, lat: 3.4516 },
  defaultZoom: 12,
  defaultLocale: 'es',
  locales: ['es', 'en'],
  // Verde Pacífico (docs/01-arquitectura.md).
  theme: {
    colors: {
      primary: '#00A86B',
      accent: '#7ED957',
      dark: '#0D2B1F',
      background: '#F0FAF4',
      cta: '#FF6B35',
    },
    fonts: {
      heading: { family: 'Montserrat', weight: 800 },
      body: { family: 'DM Sans', weight: 400 },
    },
  },
} as const;

export const DEV_SUPERADMIN = {
  // .test is reserved and never delivers mail.
  email: 'superadmin@andavibe.test',
  name: 'Superadmin de desarrollo',
} as const;

interface PlaceText {
  name: string;
  summary: string;
  whyGo: string;
  howToGet: string;
}

export interface SamplePlace {
  slug: string;
  categorySlug: string;
  zoneSlug: string;
  // Approximate, good enough to see the map in development.
  location: Point;
  isFree: boolean;
  visitMinutes: number;
  texts: Record<Locale, PlaceText>;
}

/** Five iconic places from the draft in docs/10-contenido.md. Development only. */
export const SAMPLE_PLACES: SamplePlace[] = [
  {
    slug: 'cristo-rey',
    categorySlug: 'viewpoint',
    zoneSlug: 'west',
    location: { lng: -76.565, lat: 3.4357 },
    isFree: false,
    visitMinutes: 120,
    texts: {
      es: {
        name: 'Cristo Rey',
        summary:
          'El mirador más alto de Cali, con el Cristo de brazos abiertos y toda la ciudad a los pies.',
        whyGo:
          'Desde arriba se ve el valle completo. Al atardecer, la ciudad se prende de a poquito.',
        howToGet: 'En carro o taxi por la vía a Los Cristales. A pie, solo en grupo y de día.',
      },
      en: {
        name: 'Cristo Rey',
        summary:
          "Cali's highest viewpoint, with the open-armed Christ statue and the whole city below.",
        whyGo:
          'You see the entire valley from the top. At sunset the city lights up little by little.',
        howToGet:
          'By car or taxi up the road to Los Cristales. On foot only in a group and by day.',
      },
    },
  },
  {
    slug: 'museo-la-tertulia',
    categorySlug: 'museum',
    zoneSlug: 'west',
    location: { lng: -76.544, lat: 3.4447 },
    isFree: false,
    visitMinutes: 90,
    texts: {
      es: {
        name: 'Museo La Tertulia',
        summary:
          'Arte moderno y contemporáneo a orillas del río Cali, con cine y exposiciones que rotan.',
        whyGo:
          'Es el museo de arte de referencia en la ciudad y queda a un paso del Bulevar del Río.',
        howToGet: 'A pie desde el Bulevar del Río siguiendo el río hacia el oeste, o en taxi.',
      },
      en: {
        name: 'La Tertulia Museum',
        summary:
          'Modern and contemporary art by the Cali River, with films and rotating exhibitions.',
        whyGo: "It is the city's main art museum, a short walk from the Bulevar del Río.",
        howToGet: 'Walk west along the river from the Bulevar del Río, or take a taxi.',
      },
    },
  },
  {
    slug: 'la-ermita',
    categorySlug: 'heritage',
    zoneSlug: 'downtown',
    location: { lng: -76.5326, lat: 3.4536 },
    isFree: true,
    visitMinutes: 30,
    texts: {
      es: {
        name: 'La Ermita',
        summary: 'La iglesia gótica blanca y azul junto al río, la postal más conocida de Cali.',
        whyGo: 'Es la foto obligada del centro y queda en plena caminata por el Bulevar del Río.',
        howToGet: 'En MIO hasta la estación Centro o a pie por el Bulevar del Río.',
      },
      en: {
        name: 'La Ermita',
        summary: "The white and blue Gothic church by the river, Cali's best-known postcard.",
        whyGo: "It is downtown's must-take photo, right on the walk along the Bulevar del Río.",
        howToGet: 'Take the MIO to Centro station or walk along the Bulevar del Río.',
      },
    },
  },
  {
    slug: 'san-antonio',
    categorySlug: 'neighborhood',
    zoneSlug: 'west',
    location: { lng: -76.5388, lat: 3.4483 },
    isFree: true,
    visitMinutes: 120,
    texts: {
      es: {
        name: 'San Antonio',
        summary:
          'Barrio colonial de casas bajas, cafés y cuenteros, con la capilla en lo alto de la loma.',
        whyGo:
          'Para caminar sin afán, comer bien y ver el atardecer desde el parque de la capilla.',
        howToGet: 'A pie desde el centro subiendo por la carrera 10, o en taxi hasta el parque.',
      },
      en: {
        name: 'San Antonio',
        summary:
          'Colonial neighborhood of low houses, cafés and storytellers, with a hilltop chapel.',
        whyGo: 'To stroll slowly, eat well and watch the sunset from the chapel park.',
        howToGet: 'Walk uphill from downtown along Carrera 10, or take a taxi to the park.',
      },
    },
  },
  {
    slug: 'galeria-alameda',
    categorySlug: 'market',
    zoneSlug: 'downtown',
    location: { lng: -76.5297, lat: 3.4395 },
    isFree: true,
    visitMinutes: 90,
    texts: {
      es: {
        name: 'Galería Alameda',
        summary:
          'La plaza de mercado de la cocina del Pacífico: frutas, mariscos y almuerzos caseros.',
        whyGo: 'Aquí se prueba la Cali de verdad: chontaduro, lulada y un buen encocado.',
        howToGet: 'En MIO o taxi hasta la calle 8 con carrera 26. Mejor en la mañana.',
      },
      en: {
        name: 'Galería Alameda',
        summary: 'The market of Pacific cooking: tropical fruit, seafood and home-style lunches.',
        whyGo: 'This is where you taste the real Cali: chontaduro, lulada and a good encocado.',
        howToGet: 'Take the MIO or a taxi to Calle 8 and Carrera 26. Best in the morning.',
      },
    },
  },
];

/** Placeholder media, clearly marked so it never passes for a real photo. */
export function testMediaFor(placeSlug: string) {
  return {
    publicId: `andavibe-dev/test/${placeSlug}`,
    width: 1600,
    height: 1067,
    kind: 'photo' as const,
    credit: 'MEDIO DE PRUEBA. Solo desarrollo, reemplazar por una foto real',
    license: 'own' as const,
    sourceUrl: 'https://example.com/andavibe-test-media',
    altEs: 'Imagen de prueba',
    altEn: 'Test image',
  };
}
