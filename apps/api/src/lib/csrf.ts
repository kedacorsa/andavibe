import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Config } from '../config';
import { readCookie, setCookie } from './cookies';

// The CSRF cookie lives as long as the longest session (D-029, D-030).
const CSRF_COOKIE_SECONDS = 30 * 24 * 60 * 60;
const COOKIE_VALUE = /^[A-Za-z0-9_-]{43}$/;

function sign(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

/**
 * Returns the token the client must send in X-CSRF-Token. It is an HMAC of a random value
 * kept in an httpOnly cookie, so the server stores nothing (D-030).
 */
export function issueCsrfToken(
  req: Request,
  res: Response,
  config: Pick<Config, 'cookies' | 'csrfSecret'>,
): string {
  let value = readCookie(req, config.cookies.csrf);
  if (!value || !COOKIE_VALUE.test(value)) {
    value = randomBytes(32).toString('base64url');
    setCookie(res, config, config.cookies.csrf, value, CSRF_COOKIE_SECONDS);
  }
  return sign(config.csrfSecret, value);
}

/** True only when the Origin is allowed and the header token matches the cookie. */
export function isValidCsrf(
  req: Request,
  config: Pick<Config, 'cookies' | 'csrfSecret' | 'corsOrigins'>,
): boolean {
  const origin = req.headers.origin;
  if (!origin || !config.corsOrigins.includes(origin)) return false;

  const value = readCookie(req, config.cookies.csrf);
  const token = req.get('x-csrf-token');
  if (!value || !token || !COOKIE_VALUE.test(value)) return false;

  const expected = Buffer.from(sign(config.csrfSecret, value));
  const received = Buffer.from(token);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
