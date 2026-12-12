import { ApiError } from '../../lib/browser-api';

/** The keys of `auth.errors` in the message files. */
export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailTaken'
  | 'captcha'
  | 'unavailable'
  | 'tooMany'
  | 'invalidToken'
  | 'tokenUsed'
  | 'tokenExpired'
  | 'passwordLength'
  | 'invalidEmail'
  | 'nameRequired'
  | 'alreadyVerified'
  | 'network'
  | 'generic';

const TOKEN_CODES: Record<string, AuthErrorKey> = {
  invalid_token: 'invalidToken',
  token_used: 'tokenUsed',
  token_expired: 'tokenExpired',
};

const FIELD_KEYS: Record<string, AuthErrorKey> = {
  'body.password': 'passwordLength',
  'body.email': 'invalidEmail',
  'body.name': 'nameRequired',
};

/**
 * The text to show for a failed request. It goes by the error `code` and its details; the API's
 * `message` is for developers and is never shown (docs/03-api.md).
 */
export function authErrorKey(error: unknown): AuthErrorKey {
  if (!(error instanceof ApiError)) return 'generic';
  const details = error.details;
  switch (error.code) {
    case 'network':
      return 'network';
    case 'rate_limited':
      return 'tooMany';
    case 'unavailable':
      return 'unavailable';
    case 'unauthenticated':
      return 'invalidCredentials';
    case 'conflict':
      return details.some((d) => d.code === 'email_taken') ? 'emailTaken' : 'alreadyVerified';
    case 'validation_failed': {
      if (details.some((d) => d.path === 'body.captchaToken')) return 'captcha';
      const token = details.find((d) => d.path === 'body.token');
      if (token) return TOKEN_CODES[token.code] ?? 'invalidToken';
      for (const detail of details) {
        const key = detail.path ? FIELD_KEYS[detail.path] : undefined;
        if (key) return key;
      }
      return 'generic';
    }
    default:
      return 'generic';
  }
}
