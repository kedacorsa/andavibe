import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { listAddress } from './lib/list-address';

// Sends / to /{locale} by the browser language and maps the translated segments to the
// folders under src/app/[locale] (docs/04-pantallas.md).
const localize = createMiddleware(routing);

const REWRITE = 'x-middleware-rewrite';

export default function proxy(request: NextRequest) {
  const response = localize(request);
  if (response.headers.has('location')) return response;

  // A shared cache does not store an answer with a cookie. The browser writes the language one
  // itself when the visitor changes language (D-089).
  response.headers.delete('set-cookie');

  const internal = new URL(response.headers.get(REWRITE) ?? request.url);
  const list = listAddress(internal);
  if (list) {
    response.headers.set(REWRITE, new URL(list, internal).href);
    response.headers.delete('x-middleware-next');
  }
  return response;
}

export const config = {
  // Everything except the API route, Next.js internals, the tab and Apple icons (D-083) and
  // files with an extension.
  matcher: ['/((?!api|_next|_vercel|icon|apple-icon|.*\\..*).*)'],
};
