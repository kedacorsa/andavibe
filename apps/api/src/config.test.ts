import { describe, expect, it } from 'vitest';
import { loadConfig, TURNSTILE_TEST_SECRETS } from './config';

const VALID = {
  NODE_ENV: 'test',
  API_PORT: '4000',
  DATABASE_URL: 'postgres://user:secret-value@localhost:5432/andavibe',
  DB_POOL_MAX: '10',
  REDIS_URL: 'redis://localhost:6379',
  CORS_ORIGINS: 'http://localhost:3000, http://localhost:3001/',
  TRUST_PROXY: '1',
  SESSION_COOKIE_NAME: 'av_session',
  SESSION_COOKIE_DOMAIN: '',
  CSRF_SECRET: 'x'.repeat(32),
  TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  WEB_URL: 'http://localhost:3000/',
  API_URL: 'http://localhost:4000/',
  ADMIN_URL: 'http://localhost:3001/',
  TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
  MAIL_TRANSPORT: 'file',
  MAIL_FROM: 'AndaVibe <no-reply@andavibe.test>',
  MEDIA_TRANSPORT: 'memory',
};

describe('loadConfig', () => {
  it('reads a complete environment', () => {
    expect(loadConfig(VALID)).toEqual({
      env: 'test',
      port: 4000,
      databaseUrl: VALID.DATABASE_URL,
      dbPoolMax: 10,
      redisUrl: VALID.REDIS_URL,
      corsOrigins: ['http://localhost:3000', 'http://localhost:3001'],
      trustProxy: 1,
      cookies: { session: 'av_session', csrf: 'av_session_csrf', domain: undefined },
      csrfSecret: VALID.CSRF_SECRET,
      totpKey: Buffer.alloc(32, 7),
      webUrl: 'http://localhost:3000',
      apiUrl: 'http://localhost:4000',
      adminUrl: 'http://localhost:3001',
      captchaSecret: '1x0000000000000000000000000000000AA',
      google: undefined,
      mail: {
        transport: 'file',
        from: 'AndaVibe <no-reply@andavibe.test>',
        resendApiKey: undefined,
      },
      media: { transport: 'memory' },
    });
  });

  it('keeps a cookie domain when one is set', () => {
    expect(loadConfig({ ...VALID, SESSION_COOKIE_DOMAIN: '.andavibe.com' }).cookies.domain).toBe(
      '.andavibe.com',
    );
  });

  it('names every missing variable', () => {
    expect(() => loadConfig({ NODE_ENV: 'test' })).toThrow(
      /API_PORT, DATABASE_URL, DB_POOL_MAX, REDIS_URL, CORS_ORIGINS, TRUST_PROXY, SESSION_COOKIE_NAME, CSRF_SECRET, TOTP_ENCRYPTION_KEY, WEB_URL, API_URL, ADMIN_URL, MAIL_TRANSPORT, MAIL_FROM, MEDIA_TRANSPORT, TURNSTILE_SECRET_KEY/,
    );
  });

  it('rejects a short CSRF secret and a bad origin list', () => {
    expect(() => loadConfig({ ...VALID, CSRF_SECRET: 'short' })).toThrow(/CSRF_SECRET/);
    expect(() =>
      loadConfig({ ...VALID, TOTP_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64') }),
    ).toThrow(/TOTP_ENCRYPTION_KEY/);
    expect(() => loadConfig({ ...VALID, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it('only sends mail through Resend in production, with its key', () => {
    expect(() => loadConfig({ ...VALID, NODE_ENV: 'production' })).toThrow(/MAIL_TRANSPORT/);
    expect(() => loadConfig({ ...VALID, MAIL_TRANSPORT: 'resend' })).toThrow(/RESEND_API_KEY/);
    expect(
      loadConfig({
        ...VALID,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'resend',
        RESEND_API_KEY: 'k',
        MEDIA_TRANSPORT: 'cloudinary',
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
        REVALIDATE_SECRET: 'x'.repeat(32),
        WEB_SIGNING_SECRET: 'w'.repeat(32),
        TURNSTILE_SECRET_KEY: 'real-turnstile-secret',
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
      }).mail.transport,
    ).toBe('resend');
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

describe('media transport (D-038)', () => {
  it('needs the three Cloudinary variables to use Cloudinary', () => {
    expect(() => loadConfig({ ...VALID, MEDIA_TRANSPORT: 'cloudinary' })).toThrow(
      /CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET/,
    );
    expect(
      loadConfig({
        ...VALID,
        MEDIA_TRANSPORT: 'cloudinary',
        CLOUDINARY_CLOUD_NAME: 'demo',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
      }).media,
    ).toEqual({ transport: 'cloudinary', cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' });
  });

  it('refuses the memory store in production', () => {
    expect(() =>
      loadConfig({
        ...VALID,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'resend',
        RESEND_API_KEY: 'k',
      }),
    ).toThrow(/MEDIA_TRANSPORT/);
  });
});

describe('web revalidation (D-071)', () => {
  const PRODUCTION = {
    ...VALID,
    NODE_ENV: 'production',
    MAIL_TRANSPORT: 'resend',
    RESEND_API_KEY: 'k',
    MEDIA_TRANSPORT: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: 'demo',
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
    WEB_SIGNING_SECRET: 'w'.repeat(32),
    TURNSTILE_SECRET_KEY: 'real-turnstile-secret',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
  };

  it('is optional in development and required in production', () => {
    expect(loadConfig({ ...VALID, REVALIDATE_SECRET: '' }).revalidateSecret).toBeUndefined();
    expect(() => loadConfig(PRODUCTION)).toThrow(/REVALIDATE_SECRET/);
    expect(loadConfig({ ...PRODUCTION, REVALIDATE_SECRET: 'x'.repeat(32) }).revalidateSecret).toBe(
      'x'.repeat(32),
    );
  });

  it('refuses a short secret', () => {
    expect(() => loadConfig({ ...VALID, REVALIDATE_SECRET: 'short' })).toThrow(/REVALIDATE_SECRET/);
  });
});

describe('signed reads of the web (D-074)', () => {
  const PRODUCTION = {
    ...VALID,
    NODE_ENV: 'production',
    MAIL_TRANSPORT: 'resend',
    RESEND_API_KEY: 'k',
    MEDIA_TRANSPORT: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: 'demo',
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
    REVALIDATE_SECRET: 'x'.repeat(32),
    TURNSTILE_SECRET_KEY: 'real-turnstile-secret',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
  };

  it('is optional in development and required in production', () => {
    expect(loadConfig({ ...VALID, WEB_SIGNING_SECRET: '' }).webSigningSecret).toBeUndefined();
    expect(() => loadConfig(PRODUCTION)).toThrow(/WEB_SIGNING_SECRET/);
    expect(loadConfig({ ...PRODUCTION, WEB_SIGNING_SECRET: 'w'.repeat(32) }).webSigningSecret).toBe(
      'w'.repeat(32),
    );
  });

  it('refuses a short secret', () => {
    expect(() => loadConfig({ ...VALID, WEB_SIGNING_SECRET: 'short' })).toThrow(
      /WEB_SIGNING_SECRET/,
    );
  });
});

describe('captcha and Google (D-078, D-081)', () => {
  const PRODUCTION = {
    ...VALID,
    NODE_ENV: 'production',
    MAIL_TRANSPORT: 'resend',
    RESEND_API_KEY: 'k',
    MEDIA_TRANSPORT: 'cloudinary',
    CLOUDINARY_CLOUD_NAME: 'demo',
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
    REVALIDATE_SECRET: 'x'.repeat(32),
    WEB_SIGNING_SECRET: 'w'.repeat(32),
    TURNSTILE_SECRET_KEY: 'real-turnstile-secret',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
  };

  it('accepts the production environment with real keys', () => {
    expect(loadConfig(PRODUCTION).captchaSecret).toBe('real-turnstile-secret');
  });

  it('refuses to start in production with any Turnstile test key', () => {
    for (const key of TURNSTILE_TEST_SECRETS) {
      expect(() => loadConfig({ ...PRODUCTION, TURNSTILE_SECRET_KEY: key })).toThrow(
        /TURNSTILE_SECRET_KEY/,
      );
    }
  });

  it('allows the test keys in development', () => {
    for (const key of TURNSTILE_TEST_SECRETS) {
      expect(loadConfig({ ...VALID, TURNSTILE_SECRET_KEY: key }).captchaSecret).toBe(key);
    }
  });

  it('requires the Google client in production, and both of its values anywhere', () => {
    expect(() => loadConfig({ ...PRODUCTION, GOOGLE_CLIENT_ID: '' })).toThrow(/GOOGLE_CLIENT_ID/);
    expect(() => loadConfig({ ...VALID, GOOGLE_CLIENT_ID: 'id' })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(
      loadConfig({ ...VALID, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }).google,
    ).toEqual({ clientId: 'id', clientSecret: 'secret' });
  });
});
