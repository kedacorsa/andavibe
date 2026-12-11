import type { Locale } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { PUBLIC_API_URL } from '../../lib/config';

/** Starts the Google sign-in at the API, which comes back to `next` (D-078). */
export function GoogleButton({ locale, next }: { locale: Locale; next: string | null }) {
  const t = useTranslations('auth');
  const url = new URL('/v1/auth/google', PUBLIC_API_URL);
  url.searchParams.set('locale', locale);
  if (next) url.searchParams.set('next', next);
  return (
    <a
      href={url.href}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-dark px-4 py-3 font-medium hover:bg-dark/5"
    >
      {t('google')}
    </a>
  );
}
