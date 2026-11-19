import { messages } from './messages';

type KnownCode = keyof typeof messages.errors;

function isKnown(code: unknown): code is KnownCode {
  return typeof code === 'string' && code in messages.errors;
}

/**
 * The text the panel shows for a failed request. It goes by the error `code`; the API's
 * `message` is for developers and is never shown (docs/03-api.md).
 */
export function errorText(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return messages.errors[isKnown(code) ? code : 'internal_error'];
}
