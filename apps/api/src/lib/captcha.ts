import { AppError } from './errors';
import type { Logger } from './logger';

/**
 * Checks the captcha token a form sends (control 12, D-081). Tests swap it for one that
 * needs no network.
 */
export interface CaptchaVerifier {
  /** True if the token is good. Throws `unavailable` if the provider does not answer. */
  verify(token: string, ip: string): Promise<boolean>;
}

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** Long enough for a healthy provider; a hung one does not hold the visitor. */
const TIMEOUT_MS = 3_000;

export function createTurnstileVerifier(options: {
  secret: string;
  logger: Logger;
  fetch?: typeof fetch;
}): CaptchaVerifier {
  const send = options.fetch ?? fetch;
  return {
    async verify(token, ip) {
      let body: { success?: unknown; 'error-codes'?: unknown };
      try {
        const res = await send(SITEVERIFY, {
          method: 'POST',
          body: new URLSearchParams({ secret: options.secret, response: token, remoteip: ip }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        body = (await res.json()) as typeof body;
      } catch (error) {
        options.logger.warn(
          { reason: error instanceof Error ? error.name : 'unknown' },
          'captcha provider did not answer',
        );
        // Failing closed: a sign-up never goes through without a checked captcha.
        throw new AppError('unavailable', 'No pudimos revisar el captcha');
      }
      return body.success === true;
    },
  };
}

/** For tests and local work without network: only the token `valid` passes. */
export class MemoryCaptcha implements CaptchaVerifier {
  static readonly VALID = 'valid';
  verify(token: string): Promise<boolean> {
    return Promise.resolve(token === MemoryCaptcha.VALID);
  }
}
