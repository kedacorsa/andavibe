import { verifyWebRequest, WEB_SIGNATURE_HEADER } from '@andavibe/shared/web-signature';
import { describe, expect, it } from 'vitest';
import { apiReadHeaders } from './api-headers';

const SECRET = 'w'.repeat(32);

describe('apiReadHeaders (D-074)', () => {
  it('signs the path and query the API receives', () => {
    const url = new URL('/v1/cali/places?locale=es&limit=24', 'http://api.test');
    const signature = apiReadHeaders(url, SECRET)[WEB_SIGNATURE_HEADER] ?? '';

    expect(verifyWebRequest(SECRET, 'GET', '/v1/cali/places?locale=es&limit=24', signature)).toBe(
      true,
    );
  });

  it('sends no signature without a secret', () => {
    const headers = apiReadHeaders(new URL('/v1/cali', 'http://api.test'), '');

    expect(headers).toEqual({ accept: 'application/json' });
  });
});
