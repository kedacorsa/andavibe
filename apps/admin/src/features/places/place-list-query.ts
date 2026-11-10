import type { ContentStatus } from '@andavibe/shared';

export interface PlaceFilters {
  /** Empty shows every status. */
  status: ContentStatus | '';
  q: string;
}

export const NO_FILTERS: PlaceFilters = { status: '', q: '' };

export function hasFilters(filters: PlaceFilters): boolean {
  return filters.status !== '' || filters.q.trim() !== '';
}

/**
 * The path of the panel list for these filters (docs/03-api.md). This screen lists places;
 * getaways get their own in sprint 3.
 */
export function placeListPath(city: string, filters: PlaceFilters, cursor?: string): string {
  const params = new URLSearchParams({ kind: 'place' });
  if (filters.status) params.set('status', filters.status);
  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  return `/v1/${encodeURIComponent(city)}/admin/places?${params.toString()}`;
}
