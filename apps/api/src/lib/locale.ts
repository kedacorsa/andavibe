import type { Locale } from '@andavibe/shared';
import type { TenantContext } from './context';
import { AppError } from './errors';

export interface LocalePair {
  locale: Locale;
  /** The city's default locale, used when a translation is missing (docs/01-arquitectura.md). */
  fallback: Locale;
}

/** The requested locale, or the city's default. A locale the city does not offer is a 400. */
export function resolveLocale(requested: Locale | undefined, tenant: TenantContext): LocalePair {
  const locale = requested ?? (tenant.defaultLocale as Locale);
  if (!tenant.locales.includes(locale)) {
    throw new AppError('validation_failed', undefined, [
      { path: 'query.locale', code: 'unsupported_locale' },
    ]);
  }
  return { locale, fallback: tenant.defaultLocale as Locale };
}

/**
 * Picks the translation in the requested locale or, if it is missing, the one in the
 * default locale, and says which one it used.
 */
export function pickTranslation<T>(
  requested: T | null,
  inDefault: T | null,
): { value: T | null; fallback: boolean } {
  if (requested !== null) return { value: requested, fallback: false };
  return { value: inDefault, fallback: inDefault !== null };
}
