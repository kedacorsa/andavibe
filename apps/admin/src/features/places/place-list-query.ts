import type { ContentStatus, PlaceKind } from '@andavibe/shared';

export interface PlaceFilters {
  /** Empty shows every status. */
  status: ContentStatus | '';
  q: string;
}

export const NO_FILTERS: PlaceFilters = { status: '', q: '' };

export function hasFilters(filters: PlaceFilters): boolean {
  return filters.status !== '' || filters.q.trim() !== '';
}

/** Where each kind lives in the panel. Stops are edited from their route (D-053). */
const KIND_SEGMENTS: Record<PlaceKind, string> = {
  place: 'lugares',
  getaway: 'escapadas',
  stop: 'lugares',
};

/** The list screen of a kind; a stop goes back to the routes. */
export function kindListHref(city: string, kind: PlaceKind): string {
  return `/${city}/${kind === 'stop' ? 'rutas' : KIND_SEGMENTS[kind]}`;
}

/** The form of one place, getaway or stop. */
export function kindEditHref(city: string, kind: PlaceKind, id: string): string {
  return `/${city}/${KIND_SEGMENTS[kind]}/${id}`;
}

/** The path of the panel list for these filters and this kind (docs/03-api.md). */
export function placeListPath(
  city: string,
  filters: PlaceFilters,
  cursor?: string,
  kind: PlaceKind = 'place',
): string {
  const params = new URLSearchParams({ kind });
  if (filters.status) params.set('status', filters.status);
  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  return `/v1/${encodeURIComponent(city)}/admin/places?${params.toString()}`;
}
