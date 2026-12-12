import { filtersQuery, parsePlaceFilters, type PlaceListFilters } from './place-filters';

// A page that reads the query on the server can never be cached. So the proxy moves a list with
// filters or a cursor to an internal address that carries them in the path, and every version
// of the list is a cached page. The visitor keeps seeing /es/cali/lugares?zone=oeste (D-089).

const LIST = /^\/[^/]+\/[^/]+\/(places|routes|getaways)$/;

/** Filters as one path segment, always in the same order: one page per filtered list. */
export function listSegment(filters: PlaceListFilters): string {
  return encodeURIComponent(new URLSearchParams(filtersQuery(filters)).toString());
}

/** The filters of a path segment, or null if this is not how the proxy writes them. */
export function parseListSegment(segment: string): PlaceListFilters | null {
  let query: string;
  try {
    query = decodeURIComponent(segment);
  } catch {
    return null;
  }
  const filters = parsePlaceFilters(Object.fromEntries(new URLSearchParams(query)));
  const canonical = new URLSearchParams(filtersQuery(filters)).toString();
  return canonical !== '' && canonical === query ? filters : null;
}

/**
 * Where a list with filters lives, from its internal address; null when the plain page serves
 * it. Anything else in the query, such as a campaign tag, does not make another page.
 */
export function listAddress(url: URL): string | null {
  const section = LIST.exec(url.pathname)?.[1];
  if (!section) return null;
  const query: Record<string, string[]> = {};
  for (const [key, value] of url.searchParams) (query[key] ??= []).push(value);
  const filters = parsePlaceFilters(query);
  // Only places have filters; routes and getaways just have pages.
  const own = section === 'places' ? filters : { cursor: filters.cursor };
  const segment = listSegment(own);
  return segment ? `${url.pathname}/list/${segment}` : null;
}
