import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const VALID = {
  NODE_ENV: 'test',
  API_PORT: '4000',
  DATABASE_URL: 'postgres://user:secret-value@localhost:5432/andavibe',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadConfig', () => {
  it('reads a complete environment', () => {
    expect(loadConfig(VALID)).toEqual({
      env: 'test',
      port: 4000,
      databaseUrl: VALID.DATABASE_URL,
      redisUrl: VALID.REDIS_URL,
    });
  });

  it('names every missing variable', () => {
    expect(() => loadConfig({ NODE_ENV: 'test' })).toThrow(/API_PORT, DATABASE_URL, REDIS_URL/);
  });

  it('never prints a value in the error', () => {
    expect(() => loadConfig({ ...VALID, API_PORT: 'not-a-port' })).toThrow(/API_PORT/);
    try {
      loadConfig({ ...VALID, API_PORT: 'not-a-port' });
    } catch (error) {
      expect(String(error)).not.toContain('secret-value');
      expect(String(error)).not.toContain('not-a-port');
    }
  });
});
