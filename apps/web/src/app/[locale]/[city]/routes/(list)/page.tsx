import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RoutesList } from '../../../../../features/routes/routes-list';
import { listRoutesPage } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { parseCursor, type SearchParams } from '../../../../../lib/place-filters';
import { pageMetadata } from '../../../../../lib/seo';

// Routes: one hour, and on publish (docs/04-pantallas.md).
export const revalidate = 3600;

const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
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

export default async function RoutesRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const cursor = parseCursor(await searchParams);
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
