import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

// Sends / to /{locale} by the browser language and maps the translated segments to the
// folders under src/app/[locale] (docs/04-pantallas.md).
export default createMiddleware(routing);

export const config = {
  // Everything except the API route, Next.js internals, the tab and Apple icons (D-083) and
  // files with an extension.
  matcher: ['/((?!api|_next|_vercel|icon|apple-icon|.*\\..*).*)'],
};
