import type { CityConfig } from '@andavibe/shared';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { cityThemeCss } from '../lib/theme';
import { BottomNav } from './site-nav';
import { SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';

/** The frame of every page: the city theme, header, bottom bar on phones and footer. */
export async function CityShell({ config, children }: { config: CityConfig; children: ReactNode }) {
  const t = await getTranslations('nav');
  return (
    <>
      {/* The theme comes from tenants.theme, validated before it becomes CSS (D-024). */}
      <style>{cityThemeCss(config.theme)}</style>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-dark px-4 py-2 text-surface focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('skip')}
      </a>
      <SiteHeader city={config.slug} cityName={config.name} />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {children}
      </main>
      <SiteFooter cityName={config.name} />
      <BottomNav city={config.slug} />
    </>
  );
}
