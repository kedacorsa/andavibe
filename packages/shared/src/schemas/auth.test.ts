import { describe, expect, it } from 'vitest';
import {
  forgotPasswordInputSchema,
  loginInputSchema,
  PASSWORD_MAX_LENGTH,
  resetPasswordInputSchema,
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
