'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '../i18n/navigation';
import { routing } from '../i18n/routing';
import { usePage } from '../i18n/use-page';

/**
 * ES · EN, with the current one marked (D-070). The other keeps the same page: the pathname
 * is the internal one, so next-intl writes its translated segments.
 */
export function LanguageSwitcher() {
  const t = useTranslations('language');
  const current = useLocale();
  const page = usePage();

  return (
    <nav aria-label={t('label')}>
      <ul className="flex items-center rounded-full border border-dark/25 p-0.5 text-xs">
        {routing.locales.map((locale) => {
          const name = t(`names.${locale}`);
          const active = locale === current;
          return (
            <li key={locale}>
              {active ? (
                <span
                  aria-current="true"
                  className="block rounded-full bg-dark px-2.5 py-1 font-medium text-surface"
                >
                  <span aria-hidden="true">{t(`short.${locale}`)}</span>
                  <span className="sr-only">{t('current', { name })}</span>
                </span>
              ) : (
                <Link
                  // @ts-expect-error -- the params match the current pathname, whichever it is.
                  href={page}
                  locale={locale}
                  hrefLang={locale}
                  lang={locale}
                  className="block rounded-full px-2.5 py-1 hover:bg-dark/10"
                >
                  <span aria-hidden="true">{t(`short.${locale}`)}</span>
                  <span className="sr-only">{t('switchTo', { name })}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
