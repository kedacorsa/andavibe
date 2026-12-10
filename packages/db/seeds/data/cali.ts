import { type Locale, VERDE_PACIFICO } from '@andavibe/shared';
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
  theme: VERDE_PACIFICO,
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

/** The optional practical fields of a place card, per locale. */
export interface PlaceDetails {
  hoursText: string;
  costText: string;
  bestTime: string;
  safetyTip?: string;
}

/** Practical fields of the sample places, so the public card shows every block. */
export const SAMPLE_DETAILS: Record<string, Record<Locale, PlaceDetails>> = {
  'cristo-rey': {
    es: {
      hoursText: 'Todos los días, de 9 a. m. a 6 p. m.',
      costText: 'Entrada de unos 5.000 pesos',
      bestTime: 'Al atardecer, entre semana',
      safetyTip: 'Sube en carro o en grupo y baja antes de que oscurezca.',
    },
    en: {
      hoursText: 'Every day, 9 a.m. to 6 p.m.',
      costText: 'About 5,000 pesos to get in',
      bestTime: 'At sunset, on a weekday',
      safetyTip: 'Go up by car or in a group, and come down before dark.',
    },
  },
  'museo-la-tertulia': {
    es: {
      hoursText: 'De martes a domingo, de 10 a. m. a 6 p. m.',
      costText: 'Unos 10.000 pesos; algunos días es gratis',
      bestTime: 'Entre semana en la mañana',
    },
    en: {
      hoursText: 'Tuesday to Sunday, 10 a.m. to 6 p.m.',
      costText: 'About 10,000 pesos; free on some days',
      bestTime: 'Weekday mornings',
    },
  },
  'la-ermita': {
    es: {
      hoursText: 'Abierta en horario de misa; por fuera, siempre',
      costText: 'Gratis',
      bestTime: 'De noche, cuando la iluminan',
      safetyTip: 'Ojo con el celular en el bulevar cuando hay mucha gente.',
    },
    en: {
      hoursText: 'Open at mass times; the outside, always',
      costText: 'Free',
      bestTime: 'At night, when it is lit up',
      safetyTip: 'Keep an eye on your phone on the boulevard when it gets crowded.',
    },
  },
  'san-antonio': {
    es: {
      hoursText: 'El barrio, siempre; los cafés, de la tarde a la noche',
      costText: 'Gratis',
      bestTime: 'Atardecer en la colina',
    },
    en: {
      hoursText: 'The neighborhood, always; the cafés, afternoon to night',
      costText: 'Free',
      bestTime: 'Sunset on the hill',
    },
  },
  'galeria-alameda': {
    es: {
      hoursText: 'Todos los días, de 5 a. m. a 3 p. m.',
      costText: 'Gratis entrar; un almuerzo, unos 20.000 pesos',
      bestTime: 'En la mañana, antes del almuerzo',
      safetyTip: 'Lleva efectivo en billetes pequeños.',
    },
    en: {
      hoursText: 'Every day, 5 a.m. to 3 p.m.',
      costText: 'Free to walk in; lunch, about 20,000 pesos',
      bestTime: 'In the morning, before lunch',
      safetyTip: 'Bring cash in small bills.',
    },
  },
};

export interface SampleGetaway extends SamplePlace {
  travelMinutes: number;
  whatToDo: Record<Locale, string>;
}

/** Two getaways from docs/10-contenido.md, so the home page shows that block. */
export const SAMPLE_GETAWAYS: SampleGetaway[] = [
  {
    slug: 'lago-calima',
    categorySlug: 'nature',
    zoneSlug: 'rural',
    location: { lng: -76.5833, lat: 3.8833 },
    isFree: false,
    visitMinutes: 480,
    travelMinutes: 120,
    texts: {
      es: {
        name: 'Lago Calima',
        summary:
          'Viento, agua y velas a dos horas de Cali: el plan de domingo para salir del calor.',
        whyGo:
          'Es uno de los mejores lagos para kitesurf de Suramérica, y si no navegas, igual vale el paseo.',
        howToGet:
          'En carro por la vía a Buenaventura y luego a Darién. También hay buses desde la terminal.',
      },
      en: {
        name: 'Lake Calima',
        summary: 'Wind, water and sails two hours from Cali: the Sunday plan to escape the heat.',
        whyGo:
          'It is one of the best kitesurfing lakes in South America, and worth the trip even if you do not sail.',
        howToGet:
          'Drive toward Buenaventura and then Darién. Buses also leave from the bus terminal.',
      },
    },
    whatToDo: {
      es: 'Kitesurf, vela, almorzar frente al lago y pasar por el Museo Calima en Darién.',
      en: 'Kitesurfing, sailing, lunch by the lake and a stop at the Calima Museum in Darién.',
    },
  },
  {
    slug: 'la-cumbre',
    categorySlug: 'nature',
    zoneSlug: 'rural',
    location: { lng: -76.5667, lat: 3.65 },
    isFree: true,
    visitMinutes: 300,
    travelMinutes: 60,
    texts: {
      es: {
        name: 'La Cumbre',
        summary: 'Pueblo de montaña con clima frío a una hora: neblina, pandebono y caminatas.',
        whyGo: 'Es la escapada más cerca para cambiar de clima sin pasar el día en carretera.',
        howToGet: 'En carro por la vía a Dapa o por la Panorama. Buses desde la terminal de Cali.',
      },
      en: {
        name: 'La Cumbre',
        summary: 'A cool mountain town one hour away: mist, pandebono and hikes.',
        whyGo: 'It is the closest getaway to change climate without a day on the road.',
        howToGet: 'Drive via Dapa or the Panorama road. Buses leave from the Cali terminal.',
      },
    },
    whatToDo: {
      es: 'Caminar por los senderos, tomar café en la plaza y comprar dulces en el mercado.',
      en: 'Walk the trails, have coffee on the square and buy sweets at the market.',
    },
  },
];

export interface SampleRoute {
  slug: string;
  mode: 'walk';
  durationMinutes: number;
  distanceKm: string;
  coverPlace: string;
  stops: { placeSlug: string; note: Record<Locale, string> }[];
  texts: Record<Locale, { name: string; summary: string; description: string }>;
}

/** "Cali en un día", shortened to three published stops. */
export const SAMPLE_ROUTE: SampleRoute = {
  slug: 'cali-en-un-dia',
  mode: 'walk',
  durationMinutes: 360,
  distanceKm: '4.50',
  coverPlace: 'la-ermita',
  stops: [
    {
      placeSlug: 'la-ermita',
      note: { es: 'Arranca temprano en el bulevar.', en: 'Start early on the boulevard.' },
    },
    {
      placeSlug: 'museo-la-tertulia',
      note: { es: 'Camina por el río hasta el museo.', en: 'Walk along the river to the museum.' },
    },
    {
      placeSlug: 'san-antonio',
      note: { es: 'Cierra con el atardecer en la colina.', en: 'End with sunset on the hill.' },
    },
  ],
  texts: {
    es: {
      name: 'Cali en un día',
      summary: 'Lo icónico del centro y el oeste, a pie y con atardecer incluido.',
      description:
        'Una vuelta tranquila por el centro, el río y San Antonio, para quien tiene un solo día.',
    },
    en: {
      name: 'Cali in one day',
      summary: 'The icons of downtown and the west, on foot, sunset included.',
      description:
        'An easy loop through downtown, the river and San Antonio, for anyone with a single day.',
    },
  },
};

/** Marks test media: the public credit starts with it (D-070). */
export const TEST_MEDIA_CREDIT = 'Imagen de prueba';

// Sample photos of the public Cloudinary demo cloud (NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=demo).
// They are not of Cali: they only stand in until the real content arrives (D-070).
const TEST_PHOTOS: Record<string, string[]> = {
  'cristo-rey': [
    'samples/landscapes/nature-mountains',
    'samples/landscapes/landscape-panorama',
    'samples/landscapes/girl-urban-view',
  ],
  'museo-la-tertulia': ['samples/landscapes/architecture-signs', 'samples/balloons'],
  'la-ermita': ['samples/man-on-a-street', 'samples/look-up'],
  'san-antonio': ['samples/outdoor-woman', 'samples/coffee'],
  'galeria-alameda': ['samples/food/spices', 'samples/food/fish-vegetables', 'samples/breakfast'],
  'lago-calima': ['samples/landscapes/beach-boat', 'samples/people/bicycle'],
  'la-cumbre': ['samples/cup-on-a-table', 'samples/sheep'],
};

/** Marked test photos of a sample place, the cover first. Never pass for real photos. */
export function testMediaFor(placeSlug: string) {
  const ids = TEST_PHOTOS[placeSlug] ?? [];
  return ids.map((publicId) => ({
    publicId,
    width: 1600,
    height: 1067,
    format: 'jpg',
    bytes: 250_000,
    kind: 'photo' as const,
    credit: `${TEST_MEDIA_CREDIT}. Muestra de Cloudinary, no es de Cali; reemplazar por una foto real`,
    license: 'own' as const,
    sourceUrl: 'https://cloudinary.com/documentation/sample_assets',
    altEs: TEST_MEDIA_CREDIT,
    altEn: 'Test image',
  }));
}
