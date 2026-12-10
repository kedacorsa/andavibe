import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { BottomNav } from '../../../components/site-nav';
import { SiteFooter } from '../../../components/site-footer';
import { SiteHeader } from '../../../components/site-header';
import { requireCity } from '../../../lib/city';
import { cityThemeCss } from '../../../lib/theme';

/** Every page of a city: its theme, header, bottom bar on phones and footer. */
export default async function CityLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ city: string }>;
}) {
  const { city } = await params;
  const config = await requireCity(city);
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
      <SiteHeader city={city} cityName={config.name} />
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {children}
      </main>
      <SiteFooter cityName={config.name} />
      <BottomNav city={city} />
    </>
  );
}
