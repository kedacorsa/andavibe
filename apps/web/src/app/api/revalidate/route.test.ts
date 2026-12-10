import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag }));

const SECRET = 'test-only-revalidate-secret-of-32-chars';
const { POST } = await import('./route');
const { revalidateLimit } = await import('../../../lib/request-limit');

function call(
  body: unknown,
  authorization: string | null = `Bearer ${SECRET}`,
  ip = '198.51.100.1',
) {
  const headers = new Headers({ 'content-type': 'application/json', 'x-forwarded-for': ip });
  if (authorization) headers.set('authorization', authorization);
  return POST(
    new Request('http://web.test/api/revalidate', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  revalidateTag.mockClear();
  revalidateLimit.reset();
  vi.stubEnv('REVALIDATE_SECRET', SECRET);
});

describe('POST /api/revalidate', () => {
  it('expires each tag at once, without repeats', async () => {
    const res = await call({ tags: ['cali:content', 'cali:catalogs', 'cali:content'] });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { revalidated: ['cali:content', 'cali:catalogs'] } });
    expect(revalidateTag.mock.calls).toEqual([
      ['cali:content', { expire: 0 }],
      ['cali:catalogs', { expire: 0 }],
    ]);
  });

  it.each([null, 'Bearer wrong', `bearer ${SECRET}`, SECRET])(
    'answers 401 to authorization %j',
    async (authorization) => {
      expect((await call({ tags: ['cali:content'] }, authorization)).status).toBe(401);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it('stays shut when the web has no secret', async () => {
    vi.stubEnv('REVALIDATE_SECRET', '');
    expect((await call({ tags: ['cali:content'] }, 'Bearer ')).status).toBe(401);
  });

  it.each([{ tags: ['cali:anything'] }, { tags: [] }, 'not json'])(
    'answers 400 to %j',
    async (body) => {
      expect((await call(body)).status).toBe(400);
      expect(revalidateTag).not.toHaveBeenCalled();
    },
  );

  it('answers 429 with Retry-After after 30 calls a minute from one IP, right secret or not', async () => {
    for (let i = 0; i < 30; i += 1) {
      expect((await call({ tags: ['cali:content'] }, 'Bearer wrong')).status).toBe(401);
    }

    const limited = await call({ tags: ['cali:content'] });

    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await call({ tags: ['cali:content'] }, undefined, '198.51.100.2')).status).toBe(200);
  });
});
