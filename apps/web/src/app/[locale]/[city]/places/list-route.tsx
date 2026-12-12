import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacesList } from '../../../../features/places/places-list';
import { getCategories, getZones, listPlacesPage } from '../../../../lib/api';
import { requireCity } from '../../../../lib/city';
import type { PlaceListFilters } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

/** Cards per page: a grid of 4 × 6 on desktop. */
const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;

export async function placesMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/places', params: { city } },
    title: t('placesTitle', { city: config.name }),
    description: t('placesDescription', { city: config.name }),
  });
}

/** The list of places, plain or with the filters of its address. */
export async function PlacesRoute({
  params,
  filters,
}: {
  params: Params;
  filters: PlaceListFilters;
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const [page, categories, zones] = await Promise.all([
    listPlacesPage(city, locale, { ...filters, kind: 'place', limit: PAGE_SIZE }),
    getCategories(city, locale),
    getZones(city, locale),
  ]);

  return (
    <PlacesList
      city={city}
      cityName={config.name}
      filters={filters}
      places={page.items}
      nextCursor={page.nextCursor}
      categories={categories}
      zones={zones}
    />
  );
}
