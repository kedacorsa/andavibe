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
