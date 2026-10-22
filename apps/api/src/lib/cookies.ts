import { parseCookie, stringifySetCookie } from 'cookie';
import type { Request, Response } from 'express';
import type { Config } from '../config';

/** Reads one cookie from the request, or undefined. */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  return parseCookie(header)[name];
}

/**
 * Every cookie the API sets is httpOnly, Secure and SameSite=Lax, with the shared domain
 * so web and admin both send it (docs/01-arquitectura.md, D-009).
 */
export function setCookie(
  res: Response,
  config: Pick<Config, 'cookies'>,
  name: string,
  value: string,
  maxAgeSeconds: number,
): void {
  res.append(
    'Set-Cookie',
    stringifySetCookie({
      name,
      value,
      maxAge: maxAgeSeconds,
      domain: config.cookies.domain,
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    }),
  );
}

export function clearCookie(res: Response, config: Pick<Config, 'cookies'>, name: string): void {
  setCookie(res, config, name, '', 0);
}
