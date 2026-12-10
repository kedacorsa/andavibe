import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacesList } from '../../../../../features/places/places-list';
import { getCategories, getZones, listPlacesPage } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { parsePlaceFilters } from '../../../../../lib/place-filters';
import { pageMetadata } from '../../../../../lib/seo';

// Lists: 10 minutes, and on publish (docs/08-escalabilidad.md).
export const revalidate = 600;

/** Cards per page: a grid of 4 × 6 on desktop. */
const PAGE_SIZE = 24;

type Params = Promise<{ locale: Locale; city: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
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

export default async function PlacesRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const filters = parsePlaceFilters(await searchParams);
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
