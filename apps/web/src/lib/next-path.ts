import { type Locale, nextPathSchema } from '@andavibe/shared';

/**
 * The page to go back to after signing in, or null. Only paths of the web in one of its
 * languages count, so a crafted link never sends the visitor to another site (D-078).
 */
export function safeNext(value: unknown): string | null {
  const parsed = nextPathSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Where a signed-in visitor lands: the page they came from, else the home of the locale. */
export function landingOf(next: string | null, locale: Locale): string {
  return next ?? `/${locale}`;
}

/** The account screens, in both languages: coming back to one of them after signing in is useless. */
const ACCOUNT_SEGMENTS = new Set([
  'ingresar',
  'login',
  'registro',
  'signup',
  'recuperar',
  'reset',
  'verificar',
  'verify',
]);

/** The page the header's "Ingresar" should come back to: this one, unless it is an account screen. */
export function returnPathOf(pathname: string): string | null {
  const segment = pathname.split('/')[2] ?? '';
  return ACCOUNT_SEGMENTS.has(segment) ? null : safeNext(pathname);
}
