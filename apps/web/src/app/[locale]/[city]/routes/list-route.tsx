import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RoutesList } from '../../../../features/routes/routes-list';
import { listRoutesPage } from '../../../../lib/api';
import { requireCity } from '../../../../lib/city';
import type { PlaceListFilters } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;

export async function routesMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/routes', params: { city } },
    title: t('routesTitle', { city: config.name }),
    description: t('routesDescription', { city: config.name }),
  });
}

/** The list of routes, from the start or from a cursor. */
export async function RoutesRoute({
  params,
  cursor,
}: {
  params: Params;
  cursor?: PlaceListFilters['cursor'];
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const page = await listRoutesPage(city, locale, { limit: PAGE_SIZE, cursor });
  return (
    <RoutesList
      city={city}
      cityName={config.name}
      routes={page.items}
      nextCursor={page.nextCursor}
    />
  );
}
