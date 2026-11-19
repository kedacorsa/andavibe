import { describe, expect, it } from 'vitest';
import { getPublishMissing, type PublishCandidate } from './publish-rules';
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

describe('place input schemas', () => {
  it('creates a draft with only the Spanish name', () => {
    expect(createPlaceInputSchema.parse({ translations: { es: { name: ' Mirador ' } } })).toEqual({
      translations: { es: { name: 'Mirador' } },
    });
  });

  it('rejects fields that change only through their own endpoint (control 8)', () => {
    for (const field of ['status', 'tenantId', 'createdBy', 'kind', 'publishedAt']) {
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
