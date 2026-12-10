import {
  categoryOutputSchema,
  cityConfigOutputSchema,
  dataEnvelope,
  type Locale,
  placeDetailOutputSchema,
  placeSummaryOutputSchema,
  routeSummaryOutputSchema,
  zoneOutputSchema,
} from '@andavibe/shared';
import { apiUrl } from './config';

// The web only reads from the API (docs/01-arquitectura.md). Every answer is checked with the
// shared output schema, and every request carries the cache time of its page and tags that
// the API revalidates on publish (docs/08-escalabilidad.md, D-039).

/** Seconds a page and its data stay cached (docs/04-pantallas.md). */
export const CACHE_SECONDS = { list: 600, detail: 3600 } as const;

/** Cache tags, always starting with the city, as the API sends them on publish. */
export const cacheTags = {
  city: (city: string) => `${city}:city`,
  catalogs: (city: string) => `${city}:catalogs`,
  places: (city: string) => `${city}:places`,
  place: (city: string, slug: string) => `${city}:place:${slug}`,
  routes: (city: string) => `${city}:routes`,
};

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API responded ${String(status)}`);
  }
}

/** Anything with a Zod-like parse: the shared output schemas. */
interface Schema<T> {
  parse: (data: unknown) => T;
}

async function read<T>(
  path: string,
  schema: Schema<{ data: T }>,
  cache: { revalidate: number; tags: string[] },
): Promise<T | null> {
  const res = await fetch(new URL(path, apiUrl()), {
    headers: { accept: 'application/json' },
    next: cache,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status);
  const body: unknown = await res.json();
  return schema.parse(body).data;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined);
  return new URLSearchParams(entries.map(([key, value]) => [key, String(value)])).toString();
}

export function getCity(city: string) {
  return read(`/v1/${city}`, dataEnvelope(cityConfigOutputSchema), {
    revalidate: CACHE_SECONDS.list,
    tags: [cacheTags.city(city)],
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
    { revalidate: seconds, tags: [cacheTags.catalogs(city)] },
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
    { revalidate: seconds, tags: [cacheTags.catalogs(city)] },
  );
  return rows ?? [];
}

export interface PlaceFilters {
  kind?: 'place' | 'getaway';
  iconic?: boolean;
  near?: { lat: number; lng: number };
  radius?: number;
  limit?: number;
  cacheSeconds?: CacheSeconds;
}

export async function listPlaces(city: string, locale: Locale, filters: PlaceFilters = {}) {
  const { near, cacheSeconds = CACHE_SECONDS.list, ...rest } = filters;
  const path = `/v1/${city}/places?${query({
    locale,
    ...rest,
    near: near ? `${String(near.lat)},${String(near.lng)}` : undefined,
  })}`;
  const rows = await read(path, dataEnvelope(placeSummaryOutputSchema.array()), {
    revalidate: cacheSeconds,
    tags: [cacheTags.places(city)],
  });
  return rows ?? [];
}

export function getPlace(city: string, slug: string, locale: Locale) {
  return read(
    `/v1/${city}/places/${encodeURIComponent(slug)}?${query({ locale })}`,
    dataEnvelope(placeDetailOutputSchema),
    { revalidate: CACHE_SECONDS.detail, tags: [cacheTags.place(city, slug)] },
  );
}

export async function listRoutes(city: string, locale: Locale, limit = 6) {
  const rows = await read(
    `/v1/${city}/routes?${query({ locale, limit })}`,
    dataEnvelope(routeSummaryOutputSchema.array()),
    { revalidate: CACHE_SECONDS.list, tags: [cacheTags.routes(city)] },
  );
  return rows ?? [];
}
