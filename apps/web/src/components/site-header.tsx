import { getTranslations } from 'next-intl/server';
import { Link } from '../i18n/navigation';
import { Icon } from './icon';
import { LanguageSwitcher } from './language-switcher';
import { DesktopNav } from './site-nav';

/** Brand, sections (from tablets up), search and the language switcher. */
export async function SiteHeader({ city, cityName }: { city: string; cityName: string }) {
  const t = await getTranslations('nav');
  return (
    <header className="sticky top-0 z-30 border-b border-dark/10 bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link
          href={{ pathname: '/[city]', params: { city } }}
          aria-label={t('brandHome', { city: cityName })}
          className="flex items-baseline gap-2"
        >
          <span aria-hidden="true" className="font-heading text-lg">
            AndaVibe
          </span>
          <span aria-hidden="true" className="hidden text-sm sm:inline">
            {cityName}
          </span>
        </Link>
        <DesktopNav city={city} />
        <div className="flex items-center gap-3">
          <Link
            href={{ pathname: '/[city]/search', params: { city } }}
            aria-label={t('search')}
            className="rounded-full p-2 hover:bg-dark/10"
          >
            <Icon name="search" />
          </Link>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
