import { describe, expect, it } from 'vitest';
import { signWebRequest, verifyWebRequest } from './web-signature';

const SECRET = 'a'.repeat(32);
const PATH = '/v1/cali/places?locale=es&limit=24';

describe('web request signature (D-074)', () => {
  it('verifies the signature of the same method and path', () => {
    expect(verifyWebRequest(SECRET, 'GET', PATH, signWebRequest(SECRET, 'get', PATH))).toBe(true);
  });

  it('refuses another path, another query, another method or another secret', () => {
    const signature = signWebRequest(SECRET, 'GET', PATH);

    expect(verifyWebRequest(SECRET, 'GET', '/v1/cali/routes', signature)).toBe(false);
    expect(verifyWebRequest(SECRET, 'GET', `${PATH}&cursor=x`, signature)).toBe(false);
    expect(verifyWebRequest(SECRET, 'POST', PATH, signature)).toBe(false);
    expect(verifyWebRequest('b'.repeat(32), 'GET', PATH, signature)).toBe(false);
  });

  it('refuses an empty or malformed signature without throwing', () => {
    expect(verifyWebRequest(SECRET, 'GET', PATH, '')).toBe(false);
    expect(verifyWebRequest(SECRET, 'GET', PATH, 'not-a-signature')).toBe(false);
  });

  it('gives the same signature every time, so the web data cache still hits', () => {
    expect(signWebRequest(SECRET, 'GET', PATH)).toBe(signWebRequest(SECRET, 'GET', PATH));
  });
});
