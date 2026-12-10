import { type Locale, slugSchema } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PlacePage } from '../../../../../features/places/place-page';
import {
  CACHE_SECONDS,
  getCategories,
  getPlace,
  getZones,
  listPlaces,
} from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { imageUrl } from '../../../../../lib/images';
import { absoluteUrl, jsonLd, pageMetadata } from '../../../../../lib/seo';

// A place page: one hour, and right away when it is edited (docs/08-escalabilidad.md).
export const revalidate = 3600;

/** Nearby places: within 5 km, the place itself left out (docs/04-pantallas.md). */
const NEARBY = { radius: 5_000, count: 4 } as const;

type Params = Promise<{ locale: Locale; city: string; slug: string }>;

const loadPlace = cache(async (city: string, slug: string, locale: Locale) => {
  if (!slugSchema.safeParse(slug).success) notFound();
  const place = await getPlace(city, slug, locale);
  if (!place) notFound();
  return place;
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city, slug } = await params;
  const [config, place] = await Promise.all([requireCity(city), loadPlace(city, slug, locale)]);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  const cover = place.media.find((photo) => photo.isCover) ?? place.media[0] ?? null;
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/places/[slug]', params: { city, slug } },
    title: t('placeTitle', { name: place.name, city: config.name }),
    description: place.summary,
    image: cover,
    type: 'article',
  });
}

export default async function PlaceRoute({ params }: { params: Params }) {
  const { locale, city, slug } = await params;
  await requireCity(city);
  const place = await loadPlace(city, slug, locale);
  const seconds = CACHE_SECONDS.detail;
  const [around, categories, zones] = await Promise.all([
    listPlaces(city, locale, {
      near: place.location,
      radius: NEARBY.radius,
      limit: NEARBY.count + 1,
      cacheSeconds: seconds,
    }),
    getCategories(city, locale, seconds),
    getZones(city, locale, seconds),
  ]);
  const zoneNames = Object.fromEntries(zones.map((zone) => [zone.slug, zone.name]));

  const structured = jsonLd({
    '@type': 'TouristAttraction',
    name: place.name,
    description: place.summary ?? undefined,
    url: absoluteUrl({ pathname: '/[city]/places/[slug]', params: { city, slug } }, locale),
    inLanguage: locale,
    isAccessibleForFree: place.isFree,
    address: place.address ?? undefined,
    geo: { '@type': 'GeoCoordinates', latitude: place.location.lat, longitude: place.location.lng },
    image: place.media
      .map((photo) => imageUrl(photo.publicId, 1200))
      .filter((url): url is string => url !== null),
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <PlacePage
        city={city}
        place={place}
        categoryName={categories.find((category) => category.slug === place.category)?.name ?? null}
        zoneName={place.zone ? (zoneNames[place.zone] ?? null) : null}
        nearby={around.filter((item) => item.slug !== place.slug).slice(0, NEARBY.count)}
        nearbyZones={zoneNames}
      />
    </>
  );
}
