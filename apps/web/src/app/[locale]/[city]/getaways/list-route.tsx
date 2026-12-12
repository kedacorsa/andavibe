import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { GetawaysList } from '../../../../features/getaways/getaways-list';
import { CACHE_SECONDS, listPlacesPage } from '../../../../lib/api';
import { requireCity } from '../../../../lib/city';
import type { PlaceListFilters } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;

export async function getawaysMetadata({ params }: { params: Params }): Promise<Metadata> {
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

/** The list of getaways, from the start or from a cursor. */
export async function GetawaysRoute({
  params,
  cursor,
}: {
  params: Params;
  cursor?: PlaceListFilters['cursor'];
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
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
