import type { AdminPlace } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { messages } from '../../lib/messages';
import {
  draftOf,
  emptyDraft,
  fieldId,
  inputOf,
  KIND_TEXT_FIELDS,
  issueText,
  locationOf,
  mediaInputOf,
  missingOf,
  movePhoto,
  type PhotoDraft,
  photosOf,
  setCover,
} from './place-form-model';

const TEXTS = {
  name: 'Cristo Rey',
  summary: 'Mirador',
  whyGo: 'La vista',
  howToGet: 'En carro',
  whatToDo: null,
  hoursText: null,
  costText: 'Gratis',
  bestTime: null,
  safetyTip: null,
};
const PLACE: AdminPlace = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'cristo-rey',
  kind: 'place',
  status: 'draft',
  categoryId: '00000000-0000-4000-8000-00000000000c',
  zoneId: null,
  location: { lat: 3.4358, lng: -76.5647 },
  address: null,
  isIconic: true,
  isFree: true,
  visitMinutes: 60,
  travelMinutes: null,
  websiteUrl: null,
  publishedAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  translations: { es: TEXTS, en: null },
  media: [
    {
      mediaId: 'a',
      position: 0,
      isCover: true,
      publicId: 'andavibe/cali/a',
      width: 10,
      height: 10,
      kind: 'photo',
      credit: 'Ana',
      license: 'own',
      sourceUrl: null,
      altEs: null,
      altEn: null,
    },
  ],
  missing: [],
};
const photo = (mediaId: string, extra: Partial<PhotoDraft> = {}): PhotoDraft => ({
  mediaId,
  publicId: `andavibe/cali/${mediaId}`,
  kind: 'photo',
  credit: 'Ana',
  isCover: false,
  ...extra,
});

describe('draftOf and inputOf', () => {
  it('turns a place into form fields and back into the request body', () => {
    const draft = draftOf(PLACE);

    expect(draft).toMatchObject({ lat: '3.4358', lng: '-76.5647', visitMinutes: '60', zoneId: '' });
    expect(draft.translations.es.hoursText).toBe('');
    expect(draft.translations.en.name).toBe('');
    expect(inputOf(draft)).toEqual({
      translations: {
        es: { ...TEXTS, whatToDo: '', hoursText: '', bestTime: '', safetyTip: '' },
      },
      categoryId: PLACE.categoryId,
      zoneId: null,
      location: { lat: 3.4358, lng: -76.5647 },
      address: '',
      visitMinutes: 60,
      websiteUrl: null,
      isIconic: true,
      isFree: true,
    });
  });

  it('sends English only once something is written in it', () => {
    const draft = emptyDraft();
    draft.translations.es.name = 'Mirador';
    expect(inputOf(draft).translations).toEqual({ es: draft.translations.es });

    draft.translations.en.summary = 'A viewpoint';
    expect(inputOf(draft).translations).toEqual(draft.translations);
  });

  it('reads the photos in their order', () => {
    expect(photosOf(PLACE)).toEqual([photo('a', { isCover: true })]);
  });
});

describe('locationOf', () => {
  it('needs both coordinates or none', () => {
    expect(locationOf({ lat: '', lng: ' ' })).toBeNull();
    expect(locationOf({ lat: '3.43', lng: '-76.56' })).toEqual({ lat: 3.43, lng: -76.56 });
    expect(locationOf({ lat: '3.43', lng: '' })).toBe('invalid');
    expect(locationOf({ lat: 'abc', lng: '-76' })).toBe('invalid');
    expect(locationOf({ lat: '91', lng: '0' })).toBe('invalid');
  });
});

describe('missingOf and issueText', () => {
  it('lists what the screen still lacks, with a text and a field to link to', () => {
    const draft = draftOf(PLACE);
    const missing = missingOf(draft, [photo('a', { kind: 'illustration', isCover: true })]);

    expect(missing.map(issueText)).toEqual([
      'Falta: Nombre (Inglés)',
      'Falta: Resumen (Inglés)',
      'Falta: Por qué ir (Inglés)',
      'Falta: Cómo llegar (Inglés)',
      messages.placeForm.pending.real_photo_required,
    ]);
    expect(fieldId('translations.en.summary')).toBe('field-translations-en-summary');
    expect(fieldId('body.translations.en.name')).toBe('field-translations-en-name');
  });

  it('is empty when the place is complete', () => {
    const draft = draftOf({ ...PLACE, translations: { es: TEXTS, en: TEXTS } });

    expect(missingOf(draft, [photo('a', { isCover: true })])).toEqual([]);
    expect(issueText({ path: 'categoryId', code: 'required' })).toBe('Falta: Categoría');
    expect(issueText({ path: 'location', code: 'required' })).toBe('Falta: Ubicación');
  });
});

describe('photos', () => {
  const photos = [photo('a', { isCover: true }), photo('b'), photo('c')];

  it('moves a photo one step and stays put at the ends', () => {
    expect(movePhoto(photos, 2, -1).map((p) => p.mediaId)).toEqual(['a', 'c', 'b']);
    expect(movePhoto(photos, 0, 1).map((p) => p.mediaId)).toEqual(['b', 'a', 'c']);
    expect(movePhoto(photos, 0, -1)).toBe(photos);
    expect(movePhoto(photos, 2, 1)).toBe(photos);
  });

  it('keeps a single cover', () => {
    expect(setCover(photos, 'c').map((p) => p.isCover)).toEqual([false, false, true]);
  });

  it('builds the body of PUT /places/{id}/media in order', () => {
    expect(mediaInputOf(photos)).toEqual({
      items: [
        { mediaId: 'a', isCover: true },
        { mediaId: 'b', isCover: false },
        { mediaId: 'c', isCover: false },
      ],
    });
  });
});

describe('kinds (D-052, D-053)', () => {
  it('shows each kind its own texts', () => {
    expect(KIND_TEXT_FIELDS.getaway).toContain('whatToDo');
    expect(KIND_TEXT_FIELDS.getaway).not.toContain('whyGo');
    expect(KIND_TEXT_FIELDS.place).not.toContain('whatToDo');
    expect(KIND_TEXT_FIELDS.stop).toEqual(['name', 'summary', 'hoursText', 'costText']);
  });

  it('sends the time from the city for getaways only', () => {
    const draft = { ...draftOf(PLACE), travelMinutes: '90' };

    expect(inputOf(draft, 'getaway')).toMatchObject({ travelMinutes: 90 });
    expect(inputOf(draft, 'place')).not.toHaveProperty('travelMinutes');
  });

  it('asks a getaway for what to do and the time, and a stop for no photo', () => {
    const getaway = draftOf({ ...PLACE, kind: 'getaway', translations: { es: TEXTS, en: TEXTS } });
    const paths = missingOf(getaway, [photo('a', { isCover: true })], 'getaway').map(
      (issue) => issue.path,
    );
    const stop = draftOf({ ...PLACE, kind: 'stop', translations: { es: TEXTS, en: TEXTS } });

    expect(paths).toEqual([
      'translations.es.whatToDo',
      'translations.en.whatToDo',
      'travelMinutes',
    ]);
    expect(missingOf(stop, [], 'stop')).toEqual([]);
  });
});
