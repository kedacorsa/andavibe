import { createHmac, timingSafeEqual } from 'node:crypto';

// The web server signs its reads to the API so the per-IP public limit never blocks it: every
// visitor's page comes from the same server IP (D-074). Node only: imported as
// @andavibe/shared/web-signature, never from a browser.

/** Header the web server sends with every read. */
export const WEB_SIGNATURE_HEADER = 'x-andavibe-web';

/** Shortest secret accepted, as for the revalidation secret (D-071). */
export const MIN_WEB_SECRET_LENGTH = 32;

/**
 * HMAC-SHA256 of the method and the path with its query. No timestamp: Next.js keys its data
 * cache by the request headers, and a signature that changed every call would never hit it.
 * A captured signature only opens the same URL.
 */
export function signWebRequest(secret: string, method: string, pathWithQuery: string): string {
  return createHmac('sha256', secret)
    .update(`${method.toUpperCase()} ${pathWithQuery}`)
    .digest('base64url');
}

/** True when the signature was made with the secret for this method and path. */
export function verifyWebRequest(
  secret: string,
  method: string,
  pathWithQuery: string,
  signature: string,
): boolean {
  const expected = Buffer.from(signWebRequest(secret, method, pathWithQuery));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
