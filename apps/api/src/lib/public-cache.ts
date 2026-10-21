import { createHash } from 'node:crypto';
import type { Response } from 'express';
import type { AppDeps } from '../app';
import { cached } from './cache';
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
 * Answers a public read from Redis when it can, with `X-Cache: HIT` or `MISS` (D-031).
 * The loader returns the full response body, already shaped by the output schema;
 * null means the resource does not exist and answers 404, uncached.
 */
export async function sendCached(
  res: Response,
  deps: Pick<AppDeps, 'redis'>,
  key: string,
  ttlSeconds: number,
  load: () => Promise<object | null>,
): Promise<void> {
  const { value, hit } = await cached(deps.redis, key, ttlSeconds, load);
  res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
  if (value === null) throw new AppError('not_found');
  res.status(200).json(value);
}
