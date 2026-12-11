import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/browser-api';
import { authErrorKey } from './error-key';

const fail = (code: string, details: { path?: string; code: string }[] = [], status = 400) =>
  new ApiError(code, status, details);

describe('authErrorKey', () => {
  it('names the field or the link that failed', () => {
    expect(
      authErrorKey(
        fail('validation_failed', [{ path: 'body.captchaToken', code: 'invalid_captcha' }]),
      ),
    ).toBe('captcha');
    expect(
      authErrorKey(fail('validation_failed', [{ path: 'body.token', code: 'token_used' }])),
    ).toBe('tokenUsed');
    expect(
      authErrorKey(fail('validation_failed', [{ path: 'body.token', code: 'too_small' }])),
    ).toBe('invalidToken');
    expect(
      authErrorKey(fail('validation_failed', [{ path: 'body.password', code: 'too_small' }])),
    ).toBe('passwordLength');
  });

  it('tells a taken email from an email already confirmed', () => {
    expect(authErrorKey(fail('conflict', [{ path: 'body.email', code: 'email_taken' }], 409))).toBe(
      'emailTaken',
    );
    expect(authErrorKey(fail('conflict', [], 409))).toBe('alreadyVerified');
  });

  it('covers limits, the network and anything else', () => {
    expect(authErrorKey(fail('rate_limited', [], 429))).toBe('tooMany');
    expect(authErrorKey(fail('network', [], 0))).toBe('network');
    expect(authErrorKey(fail('unauthenticated', [], 401))).toBe('invalidCredentials');
    expect(authErrorKey(new Error('boom'))).toBe('generic');
  });
});
