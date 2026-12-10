import type { MediaOutput } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '../../components/icon';
import { Photo } from '../../components/photo';
import { getPathname } from '../../i18n/navigation';

/**
 * Green band with the question and the search box. On phones the text goes alone; from
 * tablets up, the cover of the first iconic place sits beside it, loaded lazily so phones
 * never download it. Text is dark on the
 * primary color (D-068).
 */
export function HomeHero({
  city,
  cityName,
  cover,
}: {
  city: string;
  cityName: string;
  cover: MediaOutput | null;
}) {
  const t = useTranslations('home');
  const locale = useLocale();
  const searchPath = getPathname({
    href: { pathname: '/[city]/search', params: { city } },
    locale,
  });
  return (
    <div className="bg-primary text-dark">
      <div className="mx-auto grid max-w-6xl md:grid-cols-2">
        <div className="px-4 py-8 md:py-14">
          <p className="text-sm">{t('eyebrow', { city: cityName })}</p>
          <h1 className="mt-1 font-heading text-3xl leading-tight md:text-5xl">
            {t('title', { city: cityName })}
          </h1>
          <p className="mt-3 max-w-md md:text-lg">{t('lead')}</p>
          <form role="search" action={searchPath} method="get" className="mt-5 flex max-w-md gap-2">
            <label htmlFor="home-search" className="sr-only">
              {t('searchLabel', { city: cityName })}
            </label>
            <input
              id="home-search"
              name="q"
              type="search"
              minLength={2}
              maxLength={80}
              placeholder={t('searchPlaceholder')}
              className="min-w-0 flex-1 rounded-xl border border-dark/20 bg-white px-3 py-2.5 placeholder:text-dark/70"
            />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-xl bg-dark px-4 font-medium text-surface"
            >
              <Icon name="search" className="h-4 w-4" />
              {t('searchSubmit')}
            </button>
          </form>
        </div>
        <div className="hidden md:block">
          <Photo
            media={cover}
            fallbackAlt=""
            sizes="50vw"
            maxWidth={1280}
            className="h-full max-h-96 w-full"
          />
        </div>
      </div>
    </div>
  );
}
