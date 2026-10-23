import { createHash } from 'node:crypto';
import type { Response } from 'express';
import type { AppDeps } from '../app';
import { cached, cacheKey } from './cache';
import { contentVersion } from './content-version';
import { AppError } from './errors';

// Durations from docs/08-escalabilidad.md and D-031.
export const CACHE_TTL = {
  detail: 60 * 60,
  list: 10 * 60,
  catalog: 10 * 60,
} as const;

/** Short, stable fingerprint of a parsed query, so equal queries share one key. */
export function queryFingerprint(query: Record<string, unknown>): string {
  const sorted = Object.keys(query)
    .sort()
    .map((key) => [key, query[key]]);
  return createHash('sha256').update(JSON.stringify(sorted)).digest('base64url').slice(0, 16);
}

/**
 * The key of a place or route read, under the city's content version (D-043):
 * `cali:es:c7:place:cristo-rey`. Null when the version cannot be read: skip the cache.
 */
export async function contentCacheKey(
  deps: Pick<AppDeps, 'redis'>,
  city: string,
  locale: string,
  ...parts: string[]
): Promise<string | null> {
  const version = await contentVersion(deps, city);
  return version === null ? null : cacheKey(city, locale, version, ...parts);
}

/**
 * Answers a public read from Redis when it can, with `X-Cache: HIT` or `MISS` (D-031).
 * The loader returns the full response body, already shaped by the output schema;
 * null means the resource does not exist and answers 404, uncached. A null key skips the
 * cache and always answers MISS.
 */
export async function sendCached(
  res: Response,
  deps: Pick<AppDeps, 'redis'>,
  key: string | null,
  ttlSeconds: number,
  load: () => Promise<object | null>,
): Promise<void> {
  const { value, hit } =
    key === null
      ? { value: await load(), hit: false }
      : await cached(deps.redis, key, ttlSeconds, load);
  res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
  if (value === null) throw new AppError('not_found');
  res.status(200).json(value);
}
