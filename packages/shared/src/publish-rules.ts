import { LOCALES, type Locale } from './constants/locales';
import type { MediaKind, PlaceKind } from './constants/kinds';
import type { PublishIssue } from './schemas/admin-places';

/**
 * The publish rules of places, getaways, stops (D-036, D-052) and routes (D-052), from
 * docs/10-contenido.md. One function for the API, which answers 422 with these issues, and
 * the admin, which lists them next to the Publish button.
 */

/** Texts that must exist in every locale to publish, by kind of place. */
export const PUBLISH_REQUIRED_TEXTS = {
  place: ['name', 'summary', 'whyGo', 'howToGet'],
  getaway: ['name', 'summary', 'howToGet', 'whatToDo'],
  stop: ['name', 'summary'],
} as const satisfies Record<PlaceKind, readonly string[]>;
type RequiredText = (typeof PUBLISH_REQUIRED_TEXTS)[PlaceKind][number];

type Texts<Field extends string> = Partial<
  Record<Locale, Partial<Record<Field, string | null | undefined>> | null>
>;

export interface PublishCandidate {
  /** Place by default. */
  kind?: PlaceKind;
  categoryId: string | null;
  location: { lat: number; lng: number } | null;
  /** Getaways only. */
  travelMinutes?: number | null;
  translations: Texts<RequiredText>;
  /** The cover photo, if the place has one. */
  cover: { kind: MediaKind } | null;
}

function isBlank(value: string | null | undefined): boolean {
  return value === null || value === undefined || value.trim() === '';
}

function missingTexts<Field extends string>(
  translations: Texts<Field>,
  fields: readonly Field[],
  prefix = 'translations',
): PublishIssue[] {
  const issues: PublishIssue[] = [];
  for (const locale of LOCALES) {
    const texts = translations[locale] ?? null;
    for (const field of fields) {
      if (isBlank(texts?.[field])) {
        issues.push({ path: `${prefix}.${locale}.${field}`, code: 'required' });
      }
    }
  }
  return issues;
}

/** Everything a place still needs before it can be published; empty when it is ready. */
export function getPublishMissing(place: PublishCandidate): PublishIssue[] {
  const kind = place.kind ?? 'place';
  const issues = missingTexts(place.translations, PUBLISH_REQUIRED_TEXTS[kind]);
  if (kind === 'getaway' && (place.travelMinutes ?? null) === null) {
    issues.push({ path: 'travelMinutes', code: 'required' });
  }
  if (place.categoryId === null) issues.push({ path: 'categoryId', code: 'required' });
  if (place.location === null) issues.push({ path: 'location', code: 'required' });
  // Never published without a real photo as cover (docs/10-contenido.md, "Fotos"). The
  // photo of a stop is optional (D-052).
  if (kind !== 'stop' && place.cover?.kind !== 'photo') {
    issues.push({ path: 'media.cover', code: 'real_photo_required' });
  }
  return issues;
}

/** Fewest stops a published route has (docs/02-modelo-de-datos.md). */
export const MIN_ROUTE_STOPS = 3;

export const ROUTE_REQUIRED_TEXTS = ['name', 'summary', 'description'] as const;

export interface RoutePublishCandidate {
  translations: Texts<(typeof ROUTE_REQUIRED_TEXTS)[number]>;
  /** The stops in order: whether their place is published and their note per locale. */
  stops: { published: boolean; note: Partial<Record<Locale, string | null>> }[];
}

/** Everything a route still needs before it can be published; empty when it is ready. */
export function getRoutePublishMissing(route: RoutePublishCandidate): PublishIssue[] {
  const issues = missingTexts(route.translations, ROUTE_REQUIRED_TEXTS);
  if (route.stops.length < MIN_ROUTE_STOPS) issues.push({ path: 'stops', code: 'min_stops' });
  route.stops.forEach((stop, index) => {
    const path = `stops.${String(index)}`;
    if (!stop.published) issues.push({ path, code: 'stop_not_published' });
    for (const locale of LOCALES) {
      if (isBlank(stop.note[locale])) {
        issues.push({ path: `${path}.note.${locale}`, code: 'required' });
      }
    }
  });
  return issues;
}
