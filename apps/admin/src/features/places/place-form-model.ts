import {
  type AdminPlace,
  getPublishMissing,
  type Locale,
  type PlaceKind,
  type PublishIssue,
} from '@andavibe/shared';
import { messages } from '../../lib/messages';

// The place form as plain data: what the editor is typing, how it becomes a request, and
// what it still needs to publish. No React here, so every rule has a test.

export const TEXT_FIELDS = [
  'name',
  'summary',
  'whyGo',
  'howToGet',
  'whatToDo',
  'hoursText',
  'costText',
  'bestTime',
  'safetyTip',
] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
export type TextsDraft = Record<TextField, string>;

/**
 * The texts each kind shows, in order (docs/10-contenido.md). A getaway is a lighter card
 * with what to do; a stop has a short card of its own (D-052).
 */
export const KIND_TEXT_FIELDS: Record<PlaceKind, readonly TextField[]> = {
  place: ['name', 'summary', 'whyGo', 'howToGet', 'hoursText', 'costText', 'bestTime', 'safetyTip'],
  getaway: ['name', 'summary', 'whatToDo', 'howToGet', 'bestTime', 'costText', 'safetyTip'],
  stop: ['name', 'summary', 'hoursText', 'costText'],
};

export interface PhotoDraft {
  mediaId: string;
  publicId: string;
  kind: 'photo' | 'illustration';
  credit: string;
  isCover: boolean;
}

/** Everything is a string while it is being typed; numbers are parsed on save. */
export interface PlaceDraft {
  translations: Record<Locale, TextsDraft>;
  categoryId: string;
  zoneId: string;
  lat: string;
  lng: string;
  address: string;
  visitMinutes: string;
  /** Getaways only. */
  travelMinutes: string;
  websiteUrl: string;
  isIconic: boolean;
  isFree: boolean;
}

const EMPTY_TEXTS: TextsDraft = {
  name: '',
  summary: '',
  whyGo: '',
  howToGet: '',
  whatToDo: '',
  hoursText: '',
  costText: '',
  bestTime: '',
  safetyTip: '',
};

export function emptyDraft(): PlaceDraft {
  return {
    translations: { es: { ...EMPTY_TEXTS }, en: { ...EMPTY_TEXTS } },
    categoryId: '',
    zoneId: '',
    lat: '',
    lng: '',
    address: '',
    visitMinutes: '',
    travelMinutes: '',
    websiteUrl: '',
    isIconic: false,
    isFree: false,
  };
}

function textsOf(texts: AdminPlace['translations'][Locale]): TextsDraft {
  const draft = { ...EMPTY_TEXTS };
  if (texts) for (const field of TEXT_FIELDS) draft[field] = texts[field] ?? '';
  return draft;
}

/** The form for a place as the API returned it. */
export function draftOf(place: AdminPlace): PlaceDraft {
  return {
    translations: { es: textsOf(place.translations.es), en: textsOf(place.translations.en) },
    categoryId: place.categoryId ?? '',
    zoneId: place.zoneId ?? '',
    lat: place.location ? String(place.location.lat) : '',
    lng: place.location ? String(place.location.lng) : '',
    address: place.address ?? '',
    visitMinutes: place.visitMinutes === null ? '' : String(place.visitMinutes),
    travelMinutes: place.travelMinutes === null ? '' : String(place.travelMinutes),
    websiteUrl: place.websiteUrl ?? '',
    isIconic: place.isIconic,
    isFree: place.isFree,
  };
}

export function photosOf(place: AdminPlace): PhotoDraft[] {
  return place.media.map(({ mediaId, publicId, kind, credit, isCover }) => ({
    mediaId,
    publicId,
    kind,
    credit,
    isCover,
  }));
}

type ParsedLocation = { lat: number; lng: number } | null | 'invalid';

/** Both coordinates, none, or a mistake: half a location is never sent. */
export function locationOf(draft: Pick<PlaceDraft, 'lat' | 'lng'>): ParsedLocation {
  const lat = draft.lat.trim();
  const lng = draft.lng.trim();
  if (lat === '' && lng === '') return null;
  const point = { lat: Number(lat), lng: Number(lng) };
  const valid =
    lat !== '' &&
    lng !== '' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180;
  return valid ? point : 'invalid';
}

function hasText(texts: TextsDraft): boolean {
  return TEXT_FIELDS.some((field) => texts[field].trim() !== '');
}

const minutesOf = (text: string) => (text.trim() === '' ? null : Number(text.trim()));

/**
 * The body for POST or PATCH /places. Every field is sent, so clearing one clears it in the
 * API too. English goes only when something was written in it: its row needs a name, and
 * the API says so if it is missing. The time from the city goes for getaways only.
 */
export function inputOf(draft: PlaceDraft, kind: PlaceKind = 'place'): Record<string, unknown> {
  const location = locationOf(draft);
  return {
    translations: {
      es: draft.translations.es,
      ...(hasText(draft.translations.en) ? { en: draft.translations.en } : {}),
    },
    categoryId: draft.categoryId || null,
    zoneId: draft.zoneId || null,
    location: location === 'invalid' ? null : location,
    address: draft.address,
    visitMinutes: minutesOf(draft.visitMinutes),
    ...(kind === 'getaway' ? { travelMinutes: minutesOf(draft.travelMinutes) } : {}),
    websiteUrl: draft.websiteUrl.trim() || null,
    isIconic: draft.isIconic,
    isFree: draft.isFree,
  };
}

/** What the place still needs to publish, from what is on screen right now (D-036, D-052). */
export function missingOf(
  draft: PlaceDraft,
  photos: PhotoDraft[],
  kind: PlaceKind = 'place',
): PublishIssue[] {
  const location = locationOf(draft);
  const cover = photos.find((photo) => photo.isCover);
  const travelMinutes = minutesOf(draft.travelMinutes);
  return getPublishMissing({
    kind,
    travelMinutes: Number.isFinite(travelMinutes) ? travelMinutes : null,
    categoryId: draft.categoryId || null,
    location: location === 'invalid' ? null : location,
    translations: draft.translations,
    cover: cover ? { kind: cover.kind } : null,
  });
}

/** The DOM id of the input behind an issue or an API error path, to link to it. */
export function fieldId(path: string): string {
  return `field-${path.replace(/^body\./, '').replaceAll('.', '-')}`;
}

/** The label of the field behind an issue or an API error path: "Resumen (Inglés)". */
export function fieldLabel(path: string): string {
  const t = messages.placeForm;
  const clean = path.replace(/^body\./, '');
  const [, locale, field] = /^translations\.(es|en)\.(\w+)$/.exec(clean) ?? [];
  if (locale && field && field in t.fields) {
    return `${t.fields[field as TextField]} (${locale === 'es' ? t.spanish : t.english})`;
  }
  const labels: Record<string, string> = {
    ...t.pendingFields,
    zoneId: t.zone,
    address: t.address,
    visitMinutes: t.visitMinutes,
    travelMinutes: t.travelMinutes,
    websiteUrl: t.websiteUrl,
  };
  return labels[clean] ?? clean;
}

/** "Falta: Resumen (Inglés)" and the like, for the list next to the Publish button. */
export function issueText(issue: PublishIssue): string {
  const t = messages.placeForm;
  if (issue.code !== 'required') return t.pending[issue.code];
  return t.pending.required.replace('{field}', fieldLabel(issue.path));
}

/** Moves a photo one step; the order of the list is the order on the page. */
export function movePhoto(photos: PhotoDraft[], index: number, step: -1 | 1): PhotoDraft[] {
  const target = index + step;
  const moved = photos[index];
  const other = photos[target];
  if (!moved || !other) return photos;
  const next = [...photos];
  next[index] = other;
  next[target] = moved;
  return next;
}

/** One cover at most (docs/02-modelo-de-datos.md). */
export function setCover(photos: PhotoDraft[], mediaId: string): PhotoDraft[] {
  return photos.map((photo) => ({ ...photo, isCover: photo.mediaId === mediaId }));
}

/** The body for PUT /places/{id}/media. */
export function mediaInputOf(photos: PhotoDraft[]) {
  return { items: photos.map(({ mediaId, isCover }) => ({ mediaId, isCover })) };
}
