import { signWebRequest, WEB_SIGNATURE_HEADER } from '@andavibe/shared/web-signature';

/**
 * Headers of a read from this server to the API. With WEB_SIGNING_SECRET, the read is signed,
 * so the per-IP public limit, which every visitor's page shares here, never blocks the site
 * (D-074). Server only: the secret has no NEXT_PUBLIC_ prefix and never reaches the browser.
 */
export function apiReadHeaders(
  url: URL,
  secret = process.env.WEB_SIGNING_SECRET,
): Record<string, string> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (secret)
    headers[WEB_SIGNATURE_HEADER] = signWebRequest(secret, 'GET', url.pathname + url.search);
  return headers;
}
