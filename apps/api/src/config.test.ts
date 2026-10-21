import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const VALID = {
  NODE_ENV: 'test',
  API_PORT: '4000',
  DATABASE_URL: 'postgres://user:secret-value@localhost:5432/andavibe',
  REDIS_URL: 'redis://localhost:6379',
  CORS_ORIGINS: 'http://localhost:3000, http://localhost:3001/',
  TRUST_PROXY: '1',
  SESSION_COOKIE_NAME: 'av_session',
  SESSION_COOKIE_DOMAIN: '',
  CSRF_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('reads a complete environment', () => {
    expect(loadConfig(VALID)).toEqual({
      env: 'test',
      port: 4000,
      databaseUrl: VALID.DATABASE_URL,
      redisUrl: VALID.REDIS_URL,
      corsOrigins: ['http://localhost:3000', 'http://localhost:3001'],
      trustProxy: 1,
      cookies: { session: 'av_session', csrf: 'av_session_csrf', domain: undefined },
      csrfSecret: VALID.CSRF_SECRET,
    });
  });

  it('keeps a cookie domain when one is set', () => {
    expect(loadConfig({ ...VALID, SESSION_COOKIE_DOMAIN: '.andavibe.com' }).cookies.domain).toBe(
      '.andavibe.com',
    );
  });

  it('names every missing variable', () => {
    expect(() => loadConfig({ NODE_ENV: 'test' })).toThrow(
      /API_PORT, DATABASE_URL, REDIS_URL, CORS_ORIGINS, TRUST_PROXY, SESSION_COOKIE_NAME, CSRF_SECRET/,
    );
  });

  it('rejects a short CSRF secret and a bad origin list', () => {
    expect(() => loadConfig({ ...VALID, CSRF_SECRET: 'short' })).toThrow(/CSRF_SECRET/);
    expect(() => loadConfig({ ...VALID, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it('never prints a value in the error', () => {
    try {
      loadConfig({ ...VALID, API_PORT: 'not-a-port', CSRF_SECRET: 'tiny-secret' });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).toMatch(/API_PORT, CSRF_SECRET/);
      expect(String(error)).not.toMatch(/secret-value|not-a-port|tiny-secret/);
    }
  });
});
