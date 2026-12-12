import {
  cacheTag,
  categoryOutputSchema,
  cityConfigOutputSchema,
  dataEnvelope,
  pageEnvelope,
  type PlaceSummary,
  type RouteSummary,
  tenantSummaryOutputSchema,
  type Locale,
  placeDetailOutputSchema,
  placeSummaryOutputSchema,
  routeDetailOutputSchema,
  routeSummaryOutputSchema,
  zoneOutputSchema,
} from '@andavibe/shared';
import { apiUrl } from './config';
import { apiReadHeaders } from './api-headers';

// The web only reads from the API (docs/01-arquitectura.md). Every answer is checked with the
// shared output schema, and every request carries the cache time of its page and the tag of
// its city that the API expires on publish (docs/08-escalabilidad.md, D-071).

/** Seconds a page and its data stay cached (docs/04-pantallas.md). */
export const CACHE_SECONDS = { list: 600, detail: 3600 } as const;

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API responded ${String(status)}`);
  }
}

/** Anything with a Zod-like parse: the shared output schemas. */
interface Schema<T> {
  parse: (data: unknown) => T;
}

interface CacheOptions {
  revalidate: number;
  tags: string[];
}

/** The whole answer, checked by its schema; null on 404. */
async function readBody<T>(
  path: string,
  schema: Schema<T>,
  cache: CacheOptions,
): Promise<T | null> {
  const url = new URL(path, apiUrl());
  const res = await fetch(url, {
    headers: apiReadHeaders(url),
    next: cache,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status);
  const body: unknown = await res.json();
  return schema.parse(body);
}

async function read<T>(
  path: string,
  schema: Schema<{ data: T }>,
  cache: CacheOptions,
): Promise<T | null> {
  return (await readBody(path, schema, cache))?.data ?? null;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined);
  return new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString();
}

/** The city is on the frame of every page, so it takes the longest time: the shortest one wins. */
export function getCity(city: string) {
  return read(`/v1/${city}`, dataEnvelope(cityConfigOutputSchema), {
    revalidate: CACHE_SECONDS.detail,
    tags: [cacheTag(city, 'city')],
  });
}

// Lists and catalogs used by a detail page take its cache time, so the page keeps its hour.
type CacheSeconds = (typeof CACHE_SECONDS)[keyof typeof CACHE_SECONDS];

export async function getCategories(
  city: string,
  locale: Locale,
  seconds: CacheSeconds = CACHE_SECONDS.list,
) {
  const rows = await read(
    `/v1/${city}/categories?${query({ kind: 'place', locale, limit: 100 })}`,
    dataEnvelope(categoryOutputSchema.array()),
    { revalidate: seconds, tags: [cacheTag(city, 'catalogs')] },
  );
  return rows ?? [];
}

export async function getZones(
  city: string,
  locale: Locale,
  seconds: CacheSeconds = CACHE_SECONDS.list,
) {
  const rows = await read(
    `/v1/${city}/zones?${query({ locale, limit: 100 })}`,
    dataEnvelope(zoneOutputSchema.array()),
    { revalidate: seconds, tags: [cacheTag(city, 'catalogs')] },
  );
  return rows ?? [];
}

export interface PlaceFilters {
  kind?: 'place' | 'getaway';
  category?: string;
  zone?: string;
  free?: boolean;
  iconic?: boolean;
  cursor?: string;
  near?: { lat: number; lng: number };
  radius?: number;
  limit?: number;
  cacheSeconds?: CacheSeconds;
}

/** One page of places, with the cursor of the next one. */
export async function listPlacesPage(city: string, locale: Locale, filters: PlaceFilters = {}) {
  const { near, cacheSeconds = CACHE_SECONDS.list, ...rest } = filters;
  const path = `/v1/${city}/places?${query({
    locale,
    ...rest,
    near: near ? `${String(near.lat)},${String(near.lng)}` : undefined,
  })}`;
  const body = await readBody(path, pageEnvelope(placeSummaryOutputSchema), {
    revalidate: cacheSeconds,
    tags: [cacheTag(city, 'content')],
  });
  return { items: body?.data ?? [], nextCursor: body?.page.nextCursor ?? null };
}

export async function listPlaces(city: string, locale: Locale, filters: PlaceFilters = {}) {
  return (await listPlacesPage(city, locale, filters)).items;
}

/** Most pages any list walks: 10 pages of 50 is far above the pilot (30 places). */
const MAX_PAGES = 10;

/** Every published place of a kind, for the map and the sitemap. */
export async function listAllPlaces(city: string, locale: Locale, kind: 'place' | 'getaway') {
  const all: PlaceSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { items, nextCursor } = await listPlacesPage(city, locale, { kind, limit: 50, cursor });
    all.push(...items);
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return all;
}

export function getPlace(city: string, slug: string, locale: Locale) {
  return read(
    `/v1/${city}/places/${encodeURIComponent(slug)}?${query({ locale })}`,
    dataEnvelope(placeDetailOutputSchema),
    { revalidate: CACHE_SECONDS.detail, tags: [cacheTag(city, 'content')] },
  );
}

/** One page of routes, with the cursor of the next one. */
export async function listRoutesPage(
  city: string,
  locale: Locale,
  options: { limit?: number; cursor?: string } = {},
) {
  const body = await readBody(
    `/v1/${city}/routes?${query({ locale, ...options })}`,
    pageEnvelope(routeSummaryOutputSchema),
    { revalidate: CACHE_SECONDS.detail, tags: [cacheTag(city, 'content')] },
  );
  return { items: body?.data ?? [], nextCursor: body?.page.nextCursor ?? null };
}

export async function listRoutes(city: string, locale: Locale, limit = 6) {
  return (await listRoutesPage(city, locale, { limit })).items;
}

/** Every published route, for the sitemap. */
export async function listAllRoutes(city: string, locale: Locale) {
  const all: RouteSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { items, nextCursor } = await listRoutesPage(city, locale, { limit: 50, cursor });
    all.push(...items);
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  return all;
}

export function getRoute(city: string, slug: string, locale: Locale) {
  return read(
    `/v1/${city}/routes/${encodeURIComponent(slug)}?${query({ locale })}`,
    dataEnvelope(routeDetailOutputSchema),
    { revalidate: CACHE_SECONDS.detail, tags: [cacheTag(city, 'content')] },
  );
}

/** Active cities, for the sitemaps. A new city shows within the hour. */
export async function listCities() {
  const rows = await read(
    `/v1/tenants?${query({ limit: 50 })}`,
    dataEnvelope(tenantSummaryOutputSchema.array()),
    {
      revalidate: CACHE_SECONDS.detail,
      tags: [],
    },
  );
  return rows ?? [];
}
