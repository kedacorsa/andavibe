import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from './browser-api';

interface Call {
  url: string;
  init: RequestInit;
}

/** A fetch that answers from a script and records what it was asked. */
function scripted(answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push({ url, init: init ?? {} });
    const next = answers.shift();
    if (!next) throw new Error('no more answers');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  };
  return { calls, client: createApiClient({ baseUrl: 'http://api.test/', fetchFn }) };
}

const csrf = (token: string) => Response.json({ data: { csrfToken: token } });
const failure = (status: number, code: string, details: unknown[] = []) =>
  Response.json({ error: { code, message: 'for developers', details } }, { status });

describe('api client', () => {
  it('reads with the session cookie and no CSRF token', async () => {
    const { calls, client } = scripted([Response.json({ data: { id: '1' } })]);

    expect(await client.get('/v1/me')).toEqual({ data: { id: '1' } });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://api.test/v1/me');
    expect(calls[0]?.init.credentials).toBe('include');
  });

  it('gets a CSRF token before the first write and reuses it after', async () => {
    const { calls, client } = scripted([
      csrf('token-1'),
      Response.json({ data: {} }),
      new Response(null, { status: 204 }),
    ]);

    await client.post('/v1/auth/login', { email: 'a@b.co', password: 'x' });
    expect(await client.post('/v1/auth/logout')).toBeUndefined();

    expect(calls.map((call) => call.url)).toEqual([
      'http://api.test/v1/auth/csrf',
      'http://api.test/v1/auth/login',
      'http://api.test/v1/auth/logout',
    ]);
    expect(new Headers(calls[1]?.init.headers).get('x-csrf-token')).toBe('token-1');
    expect(new Headers(calls[2]?.init.headers).get('x-csrf-token')).toBe('token-1');
    expect(calls[1]?.init.body).toBe('{"email":"a@b.co","password":"x"}');
  });

  it('deletes with the CSRF token and an empty body, and takes the 204', async () => {
    const { calls, client } = scripted([csrf('token-1'), new Response(null, { status: 204 })]);

    await client.delete('/v1/cali/admin/media/1');
    expect(calls[1]?.init.method).toBe('DELETE');
    expect(calls[1]?.init.body).toBe('{}');
    expect(new Headers(calls[1]?.init.headers).get('x-csrf-token')).toBe('token-1');
  });

  it('turns an error response into an ApiError with code, status and details', async () => {
    const { client } = scripted([
      csrf('t'),
      failure(422, 'not_publishable', [{ path: 'media.cover', code: 'real_photo_required' }]),
    ]);

    const error = await client.post('/v1/cali/admin/places/1/publish').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'not_publishable',
      status: 422,
      details: [{ path: 'media.cover', code: 'real_photo_required' }],
    });
  });

  it('asks for a new CSRF token once when the old one is refused', async () => {
    const { calls, client } = scripted([
      csrf('old'),
      failure(403, 'csrf_failed'),
      csrf('new'),
      Response.json({ data: { ok: true } }),
    ]);

    expect(await client.patch('/v1/cali/admin/places/1', { isFree: true })).toEqual({
      data: { ok: true },
    });
    expect(new Headers(calls[3]?.init.headers).get('x-csrf-token')).toBe('new');
  });

  it('gives up after one retry, so a real CSRF failure does not loop', async () => {
    const { calls, client } = scripted([
      csrf('a'),
      failure(403, 'csrf_failed'),
      csrf('b'),
      failure(403, 'csrf_failed'),
    ]);

    await expect(client.put('/v1/x', {})).rejects.toMatchObject({ code: 'csrf_failed' });
    expect(calls).toHaveLength(4);
  });

  it('reports a connection failure as the network code', async () => {
    const { client } = scripted([new TypeError('fetch failed')]);

    await expect(client.get('/v1/me')).rejects.toMatchObject({ code: 'network', status: 0 });
  });

  it('falls back to internal_error when the body is not the API format', async () => {
    const { client } = scripted([new Response('<html>bad gateway</html>', { status: 502 })]);

    await expect(client.get('/v1/me')).rejects.toMatchObject({
      code: 'internal_error',
      status: 502,
    });
  });
});
