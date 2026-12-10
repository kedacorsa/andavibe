import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidateTag = vi.fn();
vi.mock('next/cache', () => ({ revalidateTag }));

const SECRET = 'test-only-revalidate-secret-of-32-chars';
const { POST } = await import('./route');

function call(body: unknown, authorization: string | null = `Bearer ${SECRET}`) {
  const headers = new Headers({ 'content-type': 'application/json' });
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
});
