// How the browser writes to the API: sign-in, account, favorites (docs/01-arquitectura.md). The
// session lives in an httpOnly cookie, so every request sends credentials and nothing is kept in
// localStorage. The same pattern as the panel; each app keeps its own copy.

import { PUBLIC_API_URL } from './config';

export interface ApiErrorDetail {
  path?: string;
  code: string;
}

/** A failed request, with the `code` of the API's error format (docs/03-api.md). */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly details: ApiErrorDetail[] = [],
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

export interface ApiClient {
  get: <T>(path: string) => Promise<T>;
  post: <T>(path: string, body?: unknown) => Promise<T>;
  patch: <T>(path: string, body: unknown) => Promise<T>;
  put: <T>(path: string, body: unknown) => Promise<T>;
  /** DELETE answers 204 with no body. */
  delete: (path: string) => Promise<void>;
}

interface ErrorBody {
  error?: { code?: string; details?: ApiErrorDetail[] };
}

export function createApiClient(options: { baseUrl: string; fetchFn?: typeof fetch }): ApiClient {
  const fetchFn = options.fetchFn ?? fetch;
  const base = options.baseUrl.replace(/\/+$/, '');
  let csrfToken: string | null = null;

  async function send(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchFn(`${base}${path}`, { ...init, credentials: 'include' });
    } catch {
      throw new ApiError('network', 0);
    }
  }

  async function toError(res: Response): Promise<ApiError> {
    const body = (await res.json().catch(() => ({}))) as ErrorBody;
    return new ApiError(body.error?.code ?? 'internal_error', res.status, body.error?.details);
  }

  /** Writes need the token of GET /v1/auth/csrf, which also sets its cookie (D-030). */
  async function csrf(): Promise<string> {
    if (csrfToken) return csrfToken;
    const res = await send('/v1/auth/csrf', { method: 'GET' });
    if (!res.ok) throw await toError(res);
    const { data } = (await res.json()) as { data: { csrfToken: string } };
    csrfToken = data.csrfToken;
    return csrfToken;
  }

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    retry = true,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (method !== 'GET') {
      headers['x-csrf-token'] = await csrf();
      headers['content-type'] = 'application/json';
    }
    const res = await send(path, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    if (res.ok) return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
    const error = await toError(res);
    // The CSRF cookie may have expired: ask for a new pair once and try again.
    if (error.code === 'csrf_failed' && retry) {
      csrfToken = null;
      return request<T>(method, path, body, false);
    }
    throw error;
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    put: (path, body) => request('PUT', path, body),
    delete: (path) => request<undefined>('DELETE', path),
  };
}

/** The client of the running site. Tests build their own with a scripted fetch. */
export const api = createApiClient({ baseUrl: PUBLIC_API_URL });
