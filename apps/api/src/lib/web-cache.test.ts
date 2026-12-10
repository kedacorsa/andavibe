import { describe, expect, it, vi } from 'vitest';
import { createLogger } from './logger';
import { createHttpWebCache, MemoryWebCache } from './web-cache';

const SECRET = 'test-only-revalidate-secret-of-32-chars';

function setup(answer: () => Promise<Response>) {
  const fetch = vi.fn<typeof globalThis.fetch>(answer);
  const logger = createLogger({ level: 'silent' });
  const warn = vi.spyOn(logger, 'warn');
  const cache = createHttpWebCache({ webUrl: 'http://web.test', secret: SECRET, logger, fetch });
  return { fetch, warn, cache };
}

describe('createHttpWebCache', () => {
  it('posts the unique tags with the shared secret', async () => {
    const { fetch, cache } = setup(() => Promise.resolve(new Response(null, { status: 200 })));

    await cache.revalidate(['cali:content', 'cali:content', 'cali:catalogs']);

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toEqual(new URL('http://web.test/api/revalidate'));
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${SECRET}`);
    expect(JSON.parse(init?.body as string)).toEqual({ tags: ['cali:content', 'cali:catalogs'] });
  });

  it('sends nothing without tags', async () => {
    const { fetch, cache } = setup(() => Promise.resolve(new Response(null)));
    await cache.revalidate([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('only warns when the web refuses or does not answer', async () => {
    const refused = setup(() => Promise.resolve(new Response(null, { status: 401 })));
    await expect(refused.cache.revalidate(['cali:content'])).resolves.toBeUndefined();
    expect(refused.warn).toHaveBeenCalledOnce();

    const down = setup(() => Promise.reject(new Error('connect ECONNREFUSED')));
    await expect(down.cache.revalidate(['cali:content'])).resolves.toBeUndefined();
    expect(down.warn).toHaveBeenCalledOnce();
  });
});

describe('MemoryWebCache', () => {
  it('keeps what it was asked to expire', async () => {
    const cache = new MemoryWebCache();
    await cache.revalidate(['cali:content', 'cali:content']);
    await cache.revalidate(['cali:city']);
    expect(cache.calls).toEqual([['cali:content'], ['cali:city']]);
    expect(cache.tags).toEqual(['cali:content', 'cali:city']);
  });
});
