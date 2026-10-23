import { describe, expect, it } from 'vitest';
import type { AppDeps } from '../app';
import { bumpContentVersion, contentVersion } from './content-version';
import { createLogger } from './logger';
import { contentCacheKey } from './public-cache';

// A Redis that does not answer, as in an outage.
const down = {
  get: () => Promise.reject(new Error('connection refused')),
  incr: () => Promise.reject(new Error('connection refused')),
} as unknown as AppDeps['redis'];

describe('content version (D-043)', () => {
  it('skips the cache when the version cannot be read, so nothing stale is served', async () => {
    expect(await contentVersion({ redis: down }, 'cali')).toBeNull();
    expect(await contentCacheKey({ redis: down }, 'cali', 'es', 'places', 'abc')).toBeNull();
  });

  it('starts at c0 and puts the version after the city and locale', async () => {
    const fresh = { get: () => Promise.resolve(null) } as unknown as AppDeps['redis'];
    const bumped = { get: () => Promise.resolve('7') } as unknown as AppDeps['redis'];

    expect(await contentCacheKey({ redis: fresh }, 'cali', 'es', 'places', 'abc')).toBe(
      'cali:es:c0:places:abc',
    );
    expect(await contentCacheKey({ redis: bumped }, 'cali', 'en', 'place', 'cristo-rey')).toBe(
      'cali:en:c7:place:cristo-rey',
    );
  });

  it('never fails a saved change when the bump fails', async () => {
    await expect(
      bumpContentVersion({ redis: down, logger: createLogger({ level: 'silent' }) }, 'cali'),
    ).resolves.toBeUndefined();
  });
});
