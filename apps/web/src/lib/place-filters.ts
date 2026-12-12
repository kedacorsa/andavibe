import { slugSchema } from '@andavibe/shared';

/** Filters of the places list, read from the address so a filtered list can be shared. */
export interface PlaceListFilters {
  category?: string;
  zone?: string;
  free?: true;
  iconic?: true;
  cursor?: string;
}

export type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function slug(value: string | undefined): string | undefined {
  return value && slugSchema.safeParse(value).success ? value : undefined;
}

/** The cursor of the next page, if it looks like one; any list takes it from the address. */
export function parseCursor(params: SearchParams): string | undefined {
  const cursor = single(params.cursor);
  return cursor && cursor.length <= 500 ? cursor : undefined;
}

/** Keeps only valid values: a broken address shows the list without that filter, never an error. */
export function parsePlaceFilters(params: SearchParams): PlaceListFilters {
  const filters: PlaceListFilters = {
    category: slug(single(params.category)),
    zone: slug(single(params.zone)),
    free: single(params.free) === '1' ? true : undefined,
    iconic: single(params.iconic) === '1' ? true : undefined,
    cursor: parseCursor(params),
  };
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined));
}

/** Whether any filter narrows the list (the cursor does not). */
export function hasFilters(filters: PlaceListFilters): boolean {
  return Boolean(filters.category ?? filters.zone ?? filters.free ?? filters.iconic);
}

/** The query of a link to the list, without the cursor unless one is given. */
export function filtersQuery(filters: PlaceListFilters): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.category) query.category = filters.category;
  if (filters.zone) query.zone = filters.zone;
  if (filters.free) query.free = '1';
  if (filters.iconic) query.iconic = '1';
  if (filters.cursor) query.cursor = filters.cursor;
  return query;
}
