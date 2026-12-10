import type { AppDeps } from '../app';
import { cacheTag, type CacheTagKind } from '@andavibe/shared';
import { cacheKey } from './cache';

/** Where a city keeps the version that its place and route cache keys carry (D-043). */
export function contentVersionKey(city: string): string {
  return cacheKey(city, 'content-version');
}

/**
 * The key segment for the current version, such as `c7`. Null when Redis does not answer:
 * the caller then skips the cache, so an entry that could be stale is never served.
 */
export async function contentVersion(
  deps: Pick<AppDeps, 'redis'>,
  city: string,
): Promise<string | null> {
  try {
    const value = await deps.redis.get(contentVersionKey(city));
    return `c${value ?? '0'}`;
  } catch {
    return null;
  }
}

/**
 * Leaves every place and route entry of the city behind. Call it after the change is saved,
 * never inside its transaction: a read in between would cache the old data under the new
 * version. If Redis fails, entries expire by their TTL.
 */
export async function bumpContentVersion(
  deps: Pick<AppDeps, 'redis' | 'logger'>,
  city: string,
): Promise<void> {
  try {
    await deps.redis.incr(contentVersionKey(city));
  } catch (error) {
    deps.logger.warn(
      { city, reason: error instanceof Error ? error.message : 'unknown' },
      'content version was not bumped; cache entries expire by TTL',
    );
  }
}

/** Where the platform keeps the version of the public list of cities (D-063). */
export const CITIES_VERSION_KEY = cacheKey('platform', 'cities-version');

/** The segment for the list of cities, such as `v3`; null when Redis does not answer. */
export async function citiesVersion(deps: Pick<AppDeps, 'redis'>): Promise<string | null> {
  try {
    return `v${(await deps.redis.get(CITIES_VERSION_KEY)) ?? '0'}`;
  } catch {
    return null;
  }
}

/** Leaves the cached public list of cities behind, after a city changes (D-063). */
export async function bumpCitiesVersion(deps: Pick<AppDeps, 'redis' | 'logger'>): Promise<void> {
  try {
    await deps.redis.incr(CITIES_VERSION_KEY);
  } catch (error) {
    deps.logger.warn(
      { reason: error instanceof Error ? error.message : 'unknown' },
      'cities version was not bumped; cache entries expire by TTL',
    );
  }
}

/**
 * A published place or route changed: its Redis entries and the web pages of the city go
 * (D-043, D-071). Call it after the change is saved. `extra` names other tags the change
 * reaches, such as the catalogs for a category.
 */
export async function contentChanged(
  deps: Pick<AppDeps, 'redis' | 'logger' | 'webCache'>,
  city: string,
  extra: CacheTagKind[] = [],
): Promise<void> {
  await bumpContentVersion(deps, city);
  await deps.webCache.revalidate([
    cacheTag(city, 'content'),
    ...extra.map((kind) => cacheTag(city, kind)),
  ]);
}
