import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacePage } from '../../../../../features/places/place-page';
import { CACHE_SECONDS, getCategories, getZones, listPlaces } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { loadPlace } from '../../../../../lib/load-place';
import { pageMetadata, placeJsonLd } from '../../../../../lib/seo';

// A place page: one hour, and right away when it is edited (docs/08-escalabilidad.md).
export const revalidate = 3600;

/** Nearby places: within 5 km, the place itself left out (docs/04-pantallas.md). */
const NEARBY = { radius: 5_000, count: 4 } as const;

type Params = Promise<{ locale: Locale; city: string; slug: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city, slug } = await params;
  const [config, place] = await Promise.all([
    requireCity(city),
    loadPlace(city, slug, locale, 'place'),
  ]);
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
  const place = await loadPlace(city, slug, locale, 'place');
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

  const structured = placeJsonLd(
    place,
    { pathname: '/[city]/places/[slug]', params: { city, slug } },
    locale,
  );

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
