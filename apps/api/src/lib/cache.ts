import type { Redis } from './redis';

export interface Cached<T> {
  value: T;
  hit: boolean;
}

/**
 * Every key starts with the city, and with the locale when the content depends on it:
 * `cali:es:place:cristo-rey` (docs/08-escalabilidad.md). Two cities never share an entry.
 */
export function cacheKey(city: string, ...parts: string[]): string {
  return [city, ...parts].join(':');
}

/**
 * Read-through cache. A Redis failure never fails the request: it falls back to the loader.
 * `null` results are not stored, so a missing city or place is always looked up again.
 */
export async function cached<T>(
  redis: Redis,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T | null>,
): Promise<Cached<T | null>> {
  const stored = await redis.get(key).catch(() => null);
  if (stored !== null) {
    return { value: JSON.parse(stored) as T, hit: true };
  }
  const value = await load();
  if (value !== null) {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => undefined);
  }
  return { value, hit: false };
}
