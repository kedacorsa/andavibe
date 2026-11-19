import {
  type AdminPlace,
  type AdminRoute,
  type ContentStatus,
  getRoutePublishMissing,
  type Locale,
  type PlaceKind,
  type PublishIssue,
  type RouteMode,
} from '@andavibe/shared';
import { messages } from '../../lib/messages';

// The route form as plain data, like the place form: what is on screen, the requests it
// becomes and what it still needs to publish (D-052). No React here.

export const ROUTE_TEXT_FIELDS = ['name', 'summary', 'description'] as const;
export type RouteTextField = (typeof ROUTE_TEXT_FIELDS)[number];
export type RouteTextsDraft = Record<RouteTextField, string>;

export interface CoverDraft {
  mediaId: string;
  publicId: string;
  kind: 'photo' | 'illustration';
  credit: string;
}

export interface RouteDraft {
  translations: Record<Locale, RouteTextsDraft>;
  mode: RouteMode;
  /** Strings while typed; numbers on save. */
  durationMinutes: string;
  distanceKm: string;
  cover: CoverDraft | null;
}

/** One stop on screen: its place, as the editor knows it, and its note in both languages. */
export interface StopDraft {
  placeId: string;
  name: string;
  kind: PlaceKind;
  status: ContentStatus;
  location: { lat: number; lng: number } | null;
  note: Record<Locale, string>;
}

const EMPTY_TEXTS: RouteTextsDraft = { name: '', summary: '', description: '' };

export function emptyRouteDraft(): RouteDraft {
  return {
    translations: { es: { ...EMPTY_TEXTS }, en: { ...EMPTY_TEXTS } },
    mode: 'walk',
    durationMinutes: '',
    distanceKm: '',
    cover: null,
  };
}

function textsOf(texts: AdminRoute['translations'][Locale]): RouteTextsDraft {
  return {
    name: texts?.name ?? '',
    summary: texts?.summary ?? '',
    description: texts?.description ?? '',
  };
}

/** The form for a route as the API returned it. */
export function routeDraftOf(route: AdminRoute): RouteDraft {
  return {
    translations: { es: textsOf(route.translations.es), en: textsOf(route.translations.en) },
    mode: route.mode,
    durationMinutes: route.durationMinutes === null ? '' : String(route.durationMinutes),
    distanceKm: route.distanceKm === null ? '' : String(route.distanceKm),
    cover: route.cover
      ? {
          mediaId: route.cover.mediaId,
          publicId: route.cover.publicId,
          kind: route.cover.kind,
          credit: route.cover.credit,
        }
      : null,
  };
}

export function stopsOf(route: AdminRoute): StopDraft[] {
  return route.stops.map((stop) => ({
    placeId: stop.place.id,
    name: stop.place.name,
    kind: stop.place.kind,
    status: stop.place.status,
    location: stop.place.location,
    note: { es: stop.note.es ?? '', en: stop.note.en ?? '' },
  }));
}

/** A place picked in the editor, as a new stop without a note yet. */
export function stopFromPlace(place: AdminPlace): StopDraft {
  return {
    placeId: place.id,
    name: place.translations.es?.name ?? place.slug,
    kind: place.kind,
    status: place.status,
    location: place.location,
    note: { es: '', en: '' },
  };
}

const numberOrNull = (text: string) => (text.trim() === '' ? null : Number(text.trim()));

/** Both numbers are optional; a mistake in either blocks saving. */
export function numbersValid(draft: RouteDraft): boolean {
  return [draft.durationMinutes, draft.distanceKm].every((text) => {
    const value = numberOrNull(text);
    return value === null || (Number.isFinite(value) && value > 0);
  });
}

function hasText(texts: RouteTextsDraft): boolean {
  return ROUTE_TEXT_FIELDS.some((field) => texts[field].trim() !== '');
}

/** The body for POST or PATCH /routes. English goes only once something is written in it. */
export function routeInputOf(draft: RouteDraft): Record<string, unknown> {
  return {
    translations: {
      es: draft.translations.es,
      ...(hasText(draft.translations.en) ? { en: draft.translations.en } : {}),
    },
    mode: draft.mode,
    durationMinutes: numberOrNull(draft.durationMinutes),
    distanceKm: numberOrNull(draft.distanceKm),
    coverMediaId: draft.cover?.mediaId ?? null,
  };
}

/** The body for PUT /routes/{id}/stops: the order of the list, with both notes (D-051). */
export function stopsInputOf(stops: StopDraft[]) {
  return { items: stops.map(({ placeId, note }) => ({ placeId, note })) };
}

/** Moves a stop from one position to another; dragging and the buttons both use it. */
export function moveStop(stops: StopDraft[], from: number, to: number): StopDraft[] {
  const moved = stops[from];
  if (!moved || to < 0 || to >= stops.length || from === to) return stops;
  const next = stops.filter((_, index) => index !== from);
  next.splice(to, 0, moved);
  return next;
}

/** What the route still needs to publish, from what is on screen (D-052). */
export function routeMissingOf(draft: RouteDraft, stops: StopDraft[]): PublishIssue[] {
  return getRoutePublishMissing({
    translations: draft.translations,
    stops: stops.map((stop) => ({ published: stop.status === 'published', note: stop.note })),
  });
}

/** The label of the field behind an issue of a route: "Nota de la parada 2 (Inglés)". */
export function routeFieldLabel(path: string, stops: StopDraft[]): string {
  const t = messages.routeForm;
  const p = messages.placeForm;
  const lang = (locale: string) => (locale === 'es' ? p.spanish : p.english);
  const clean = path.replace(/^body\./, '');
  const text = /^translations\.(es|en)\.(name|summary|description)$/.exec(clean);
  if (text?.[1] && text[2]) {
    return `${t.fields[text[2] as RouteTextField]} (${lang(text[1])})`;
  }
  const note = /^stops\.(\d+)\.note\.(es|en)$/.exec(clean);
  if (note?.[1] && note[2]) {
    const stop = stops[Number(note[1])];
    return `${t.noteOf.replace('{stop}', stop?.name ?? note[1])} (${lang(note[2])})`;
  }
  const labels: Record<string, string> = {
    mode: t.mode,
    durationMinutes: t.durationMinutes,
    distanceKm: t.distanceKm,
    coverMediaId: t.cover,
    stops: t.stops,
  };
  return labels[clean] ?? clean;
}

/** "Falta: Descripción (Inglés)", "La parada Panadería no está publicada" and the like. */
export function routeIssueText(issue: PublishIssue, stops: StopDraft[]): string {
  const t = messages.routeForm;
  if (issue.code === 'stop_not_published') {
    const stop = stops[Number(issue.path.split('.')[1])];
    return t.stopNotPublished.replace('{stop}', stop?.name ?? issue.path);
  }
  if (issue.code === 'min_stops') return t.minStops;
  return messages.placeForm.pending.required.replace('{field}', routeFieldLabel(issue.path, stops));
}

/** Straight lines between the stops that have a location, in order (D-056). */
export function lineOf(stops: StopDraft[]): [number, number][] {
  return stops.flatMap<[number, number]>((stop) =>
    stop.location ? [[stop.location.lng, stop.location.lat]] : [],
  );
}
