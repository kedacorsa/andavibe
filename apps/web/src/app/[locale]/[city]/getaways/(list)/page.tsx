import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { GetawaysList } from '../../../../../features/getaways/getaways-list';
import { CACHE_SECONDS, listPlacesPage } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { parseCursor, type SearchParams } from '../../../../../lib/place-filters';
import { pageMetadata } from '../../../../../lib/seo';

// Getaways: one hour, and on publish (docs/04-pantallas.md).
export const revalidate = 3600;

const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/getaways', params: { city } },
    title: t('getawaysTitle', { city: config.name }),
    description: t('getawaysDescription', { city: config.name }),
  });
}

export default async function GetawaysRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const cursor = parseCursor(await searchParams);
  const page = await listPlacesPage(city, locale, {
    kind: 'getaway',
    limit: PAGE_SIZE,
    cursor,
    cacheSeconds: CACHE_SECONDS.detail,
  });
  return (
    <GetawaysList
      city={city}
      cityName={config.name}
      getaways={page.items}
      nextCursor={page.nextCursor}
    />
  );
}
