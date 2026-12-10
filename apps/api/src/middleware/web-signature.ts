import { verifyWebRequest, WEB_SIGNATURE_HEADER } from '@andavibe/shared/web-signature';
import type { Request } from 'express';

/**
 * True for a read signed by the web server with the shared secret (D-074). Only GET and HEAD:
 * the web server never writes through the API. Without a secret nothing is trusted.
 */
export function signedByWeb(secret: string | undefined): (req: Request) => boolean {
  return (req) => {
    if (!secret || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
    const signature = req.get(WEB_SIGNATURE_HEADER);
    return Boolean(signature) && verifyWebRequest(secret, 'GET', req.originalUrl, signature ?? '');
  };
}
