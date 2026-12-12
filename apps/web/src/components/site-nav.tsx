'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../i18n/navigation';
import { usePage } from '../i18n/use-page';
import { Icon } from './icon';
import { DESKTOP_NAV, isCurrent, MOBILE_NAV } from './nav-items';

/** Sections in the header, from tablets up. */
export function DesktopNav({ city }: { city: string }) {
  const t = useTranslations('nav');
  const { pathname } = usePage();
  return (
    <nav aria-label={t('main')} className="hidden md:block">
      <ul className="flex items-center gap-6 text-sm">
        {DESKTOP_NAV.map((item) => {
          const current = isCurrent(item, pathname);
          return (
            <li key={item.key}>
              <Link
                href={{ pathname: item.pathname, params: { city } }}
                aria-current={current ? 'page' : undefined}
                className={`border-b-2 py-1 ${current ? 'border-primary font-medium' : 'border-transparent hover:border-dark/30'}`}
              >
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The fixed bar at the bottom on phones (D-070). */
export function BottomNav({ city }: { city: string }) {
  const t = useTranslations('nav');
  const { pathname } = usePage();
  return (
    <nav
      aria-label={t('main')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-dark/10 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {MOBILE_NAV.map((item) => {
          const current = isCurrent(item, pathname);
          return (
            <li key={item.key}>
              <Link
                href={{ pathname: item.pathname, params: { city } }}
                aria-current={current ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${current ? 'font-medium' : ''}`}
              >
                <span className={current ? 'rounded-full bg-accent px-3 py-0.5' : 'px-3 py-0.5'}>
                  <Icon name={item.icon} />
                </span>
                {t(item.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
