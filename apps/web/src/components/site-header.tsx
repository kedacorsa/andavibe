import { getTranslations } from 'next-intl/server';
import { Link } from '../i18n/navigation';
import { AccountLink } from './account-link';
import { Icon } from './icon';
import { LanguageSwitcher } from './language-switcher';
import { DesktopNav } from './site-nav';

/** Brand, sections (from tablets up), search, saved, the language switcher and the account. */
export async function SiteHeader({ city, cityName }: { city: string; cityName: string }) {
  const t = await getTranslations('nav');
  return (
    <header className="sticky top-0 z-30 border-b border-dark/10 bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        {/* The visible words are the start of the name, as screen readers and voice control expect. */}
        <Link
          href={{ pathname: '/[city]', params: { city } }}
          className="flex items-baseline gap-2"
        >
          <span className="font-heading text-lg">AndaVibe</span>
          <span className="hidden text-sm sm:inline">{cityName}</span>
          <span className="sr-only">{t('homeSuffix')}</span>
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
          <Link
            href={{ pathname: '/[city]/saved', params: { city } }}
            aria-label={t('saved')}
            className="rounded-full p-2 hover:bg-dark/10"
          >
            <Icon name="heart" />
          </Link>
          <LanguageSwitcher />
          <AccountLink />
        </div>
      </div>
    </header>
  );
}
