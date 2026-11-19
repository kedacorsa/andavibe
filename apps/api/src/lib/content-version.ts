import type { AppDeps } from '../app';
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
