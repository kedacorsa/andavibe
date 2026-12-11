import { describe, expect, it } from 'vitest';
import {
  forgotPasswordInputSchema,
  loginInputSchema,
  nextPathSchema,
  PASSWORD_MAX_LENGTH,
  registerInputSchema,
  resetPasswordInputSchema,
  updateMeInputSchema,
} from './auth';

const TOKEN = 'a'.repeat(43);

describe('auth input schemas', () => {
  it('normalizes the email to lower case without spaces', () => {
    expect(loginInputSchema.parse({ email: ' Ana@Example.COM ', password: 'x' })).toEqual({
      email: 'ana@example.com',
      password: 'x',
    });
  });

  it('rejects fields outside the schema, such as isSuperadmin', () => {
    expect(
      loginInputSchema.safeParse({ email: 'a@b.co', password: 'x', isSuperadmin: true }).success,
    ).toBe(false);
  });

  it('rejects an invalid email', () => {
    expect(forgotPasswordInputSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('asks for 10 to 128 characters in a new password', () => {
    expect(
      resetPasswordInputSchema.safeParse({ token: TOKEN, password: '123456789' }).success,
    ).toBe(false);
    expect(
      resetPasswordInputSchema.safeParse({ token: TOKEN, password: '1234567890' }).success,
    ).toBe(true);
    expect(
      resetPasswordInputSchema.safeParse({
        token: TOKEN,
        password: 'x'.repeat(PASSWORD_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
  });

  it('only accepts tokens with the generated shape', () => {
    expect(
      resetPasswordInputSchema.safeParse({ token: 'short', password: 'long-enough-1' }).success,
    ).toBe(false);
  });
});

describe('account schemas of sprint 5', () => {
  const signup = {
    email: 'Ana@Example.com',
    password: 'una-clave-larga',
    name: ' Ana ',
    locale: 'es',
    captchaToken: 'token',
  };

  it('reads a sign-up and requires its captcha token', () => {
    expect(registerInputSchema.parse(signup)).toEqual({
      ...signup,
      email: 'ana@example.com',
      name: 'Ana',
    });
    const { captchaToken: _omitted, ...withoutCaptcha } = signup;
    expect(registerInputSchema.safeParse(withoutCaptcha).success).toBe(false);
    expect(forgotPasswordInputSchema.safeParse({ email: 'a@b.co' }).success).toBe(false);
  });

  it('rejects role fields in a sign-up (control 8)', () => {
    expect(registerInputSchema.safeParse({ ...signup, isSuperadmin: true }).success).toBe(false);
  });

  it('only takes web pages as the place to come back to', () => {
    for (const ok of ['/es', '/en/cali', '/es/cali/lugares/cristo-rey', '/en/cali/saved/']) {
      expect(nextPathSchema.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of [
      'https://evil.test',
      '//evil.test',
      '/es//evil.test',
      '/fr/cali',
      '/es/cali?x=1',
      '/es/../admin',
      '/es\\evil',
    ]) {
      expect(nextPathSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('asks a profile change for at least one of name and language', () => {
    expect(updateMeInputSchema.safeParse({}).success).toBe(false);
    expect(updateMeInputSchema.parse({ locale: 'en' })).toEqual({ locale: 'en' });
    expect(updateMeInputSchema.safeParse({ email: 'x@y.co' }).success).toBe(false);
  });
});
