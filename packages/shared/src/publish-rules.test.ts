import { describe, expect, it } from 'vitest';
import {
  getPublishMissing,
  getRoutePublishMissing,
  type PublishCandidate,
  type RoutePublishCandidate,
} from './publish-rules';
import {
  createPlaceInputSchema,
  placeMediaInputSchema,
  updatePlaceInputSchema,
} from './schemas/admin-places';

const TEXTS = { name: 'Cristo Rey', summary: 'Mirador', whyGo: 'La vista', howToGet: 'En carro' };
const READY: PublishCandidate = {
  categoryId: '00000000-0000-4000-8000-000000000001',
  location: { lat: 3.43, lng: -76.56 },
  translations: { es: TEXTS, en: { ...TEXTS, summary: 'Viewpoint' } },
  cover: { kind: 'photo' },
};

describe('getPublishMissing', () => {
  it('accepts a complete place', () => {
    expect(getPublishMissing(READY)).toEqual([]);
  });

  it('lists every required text missing in English', () => {
    expect(getPublishMissing({ ...READY, translations: { es: TEXTS, en: null } })).toEqual([
      { path: 'translations.en.name', code: 'required' },
      { path: 'translations.en.summary', code: 'required' },
      { path: 'translations.en.whyGo', code: 'required' },
      { path: 'translations.en.howToGet', code: 'required' },
    ]);
  });

  it('treats blank text as missing', () => {
    const translations = { es: { ...TEXTS, whyGo: '   ' }, en: TEXTS };

    expect(getPublishMissing({ ...READY, translations })).toEqual([
      { path: 'translations.es.whyGo', code: 'required' },
    ]);
  });

  it('asks for category, location and a real photo as cover', () => {
    const issues = getPublishMissing({ ...READY, categoryId: null, location: null, cover: null });

    expect(issues).toEqual([
      { path: 'categoryId', code: 'required' },
      { path: 'location', code: 'required' },
      { path: 'media.cover', code: 'real_photo_required' },
    ]);
  });

  it('never takes an illustration as the cover', () => {
    expect(getPublishMissing({ ...READY, cover: { kind: 'illustration' } })).toEqual([
      { path: 'media.cover', code: 'real_photo_required' },
    ]);
  });
});

describe('getPublishMissing for getaways and stops (D-052)', () => {
  const getawayTexts = {
    name: 'Lago Calima',
    summary: 'Viento y agua',
    howToGet: 'En carro',
    whatToDo: 'Kitesurf',
  };
  const getaway: PublishCandidate = {
    ...READY,
    kind: 'getaway',
    travelMinutes: 90,
    translations: { es: getawayTexts, en: getawayTexts },
  };

  it('accepts a complete getaway without "why go"', () => {
    expect(getPublishMissing(getaway)).toEqual([]);
  });

  it('asks a getaway for what to do and the time from the city', () => {
    const translations = { es: { ...getawayTexts, whatToDo: null }, en: getawayTexts };

    expect(getPublishMissing({ ...getaway, translations, travelMinutes: null })).toEqual([
      { path: 'translations.es.whatToDo', code: 'required' },
      { path: 'travelMinutes', code: 'required' },
    ]);
  });

  it('lets a stop go with name and summary, and without a photo', () => {
    const texts = { name: 'Panadería', summary: 'Pandebono caliente' };
    const stop: PublishCandidate = {
      ...READY,
      kind: 'stop',
      translations: { es: texts, en: texts },
      cover: null,
    };

    expect(getPublishMissing(stop)).toEqual([]);
    expect(
      getPublishMissing({ ...stop, translations: { es: texts, en: { name: 'Bakery' } } }),
    ).toEqual([{ path: 'translations.en.summary', code: 'required' }]);
  });
});

describe('getRoutePublishMissing (D-052)', () => {
  const texts = {
    name: 'Ruta del Pandebono',
    summary: 'Tres panaderías',
    description: 'Para madrugar',
  };
  const stop = { published: true, note: { es: 'Pide el de queso', en: 'Order the cheese one' } };
  const ready: RoutePublishCandidate = {
    translations: { es: texts, en: texts },
    stops: [stop, stop, stop],
  };

  it('accepts a complete route', () => {
    expect(getRoutePublishMissing(ready)).toEqual([]);
  });

  it('asks for three stops at least', () => {
    expect(getRoutePublishMissing({ ...ready, stops: [stop, stop] })).toEqual([
      { path: 'stops', code: 'min_stops' },
    ]);
  });

  it('refuses a stop that is not published, or without its note in both languages', () => {
    const stops = [stop, { published: false, note: { es: 'Nota', en: ' ' } }, stop];

    expect(getRoutePublishMissing({ ...ready, stops })).toEqual([
      { path: 'stops.1', code: 'stop_not_published' },
      { path: 'stops.1.note.en', code: 'required' },
    ]);
  });

  it('asks for name, summary and description in both languages', () => {
    expect(getRoutePublishMissing({ ...ready, translations: { es: texts, en: null } })).toEqual([
      { path: 'translations.en.name', code: 'required' },
      { path: 'translations.en.summary', code: 'required' },
      { path: 'translations.en.description', code: 'required' },
    ]);
  });
});

describe('place input schemas', () => {
  it('creates a draft with only the Spanish name', () => {
    expect(createPlaceInputSchema.parse({ translations: { es: { name: ' Mirador ' } } })).toEqual({
      kind: 'place',
      translations: { es: { name: 'Mirador' } },
    });
  });

  it('creates a getaway or a stop, and nothing else (D-053)', () => {
    const base = { translations: { es: { name: 'Lago Calima' } } };

    expect(createPlaceInputSchema.parse({ ...base, kind: 'getaway' }).kind).toBe('getaway');
    expect(createPlaceInputSchema.parse({ ...base, kind: 'stop' }).kind).toBe('stop');
    expect(createPlaceInputSchema.safeParse({ ...base, kind: 'event' }).success).toBe(false);
    expect(updatePlaceInputSchema.safeParse({ kind: 'stop' }).success).toBe(false);
  });

  it('rejects fields that change only through their own endpoint (control 8)', () => {
    for (const field of ['status', 'tenantId', 'createdBy', 'publishedAt']) {
      const result = createPlaceInputSchema.safeParse({
        translations: { es: { name: 'Mirador' } },
        [field]: 'x',
      });
      expect(result.success).toBe(false);
    }
  });

  it('limits the summary to 160 characters and clears a field with an empty string', () => {
    const tooLong = { translations: { es: { name: 'A', summary: 'x'.repeat(161) } } };
    const cleared = updatePlaceInputSchema.parse({ translations: { en: { summary: '' } } });

    expect(createPlaceInputSchema.safeParse(tooLong).success).toBe(false);
    expect(cleared).toEqual({ translations: { en: { summary: null } } });
  });

  it('refuses an empty edit and a website that is not http', () => {
    expect(updatePlaceInputSchema.safeParse({}).success).toBe(false);
    expect(updatePlaceInputSchema.safeParse({ websiteUrl: 'javascript:alert(1)' }).success).toBe(
      false,
    );
  });

  it('allows one cover at most and no repeated photo', () => {
    const a = '00000000-0000-4000-8000-00000000000a';
    const b = '00000000-0000-4000-8000-00000000000b';

    expect(
      placeMediaInputSchema.safeParse({ items: [{ mediaId: a, isCover: true }] }).success,
    ).toBe(true);
    expect(
      placeMediaInputSchema.safeParse({
        items: [
          { mediaId: a, isCover: true },
          { mediaId: b, isCover: true },
        ],
      }).success,
    ).toBe(false);
    expect(
      placeMediaInputSchema.safeParse({ items: [{ mediaId: a }, { mediaId: a }] }).success,
    ).toBe(false);
  });
});
