import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PlacePage } from '../../../../../features/places/place-page';
import { CACHE_SECONDS, getCategories, getZones } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { loadPlace } from '../../../../../lib/load-place';
import { pageMetadata, placeJsonLd } from '../../../../../lib/seo';

// A getaway page: one hour, and right away when it is edited (docs/04-pantallas.md).
export const revalidate = 3600;

type Params = Promise<{ locale: Locale; city: string; slug: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city, slug } = await params;
  const [config, getaway] = await Promise.all([
    requireCity(city),
    loadPlace(city, slug, locale, 'getaway'),
  ]);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  const cover = getaway.media.find((photo) => photo.isCover) ?? getaway.media[0] ?? null;
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/getaways/[slug]', params: { city, slug } },
    title: t('getawayTitle', { name: getaway.name, city: config.name }),
    description: getaway.summary,
    image: cover,
    type: 'article',
  });
}

/**
 * A getaway uses the place page: how to get there, travel time, what to do, best day, cost
 * and map (docs/04-pantallas.md). Nearby places belong to the city, so they are left out.
 */
export default async function GetawayRoute({ params }: { params: Params }) {
  const { locale, city, slug } = await params;
  await requireCity(city);
  const getaway = await loadPlace(city, slug, locale, 'getaway');
  const seconds = CACHE_SECONDS.detail;
  const [categories, zones] = await Promise.all([
    getCategories(city, locale, seconds),
    getZones(city, locale, seconds),
  ]);
  const structured = placeJsonLd(
    getaway,
    { pathname: '/[city]/getaways/[slug]', params: { city, slug } },
    locale,
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <PlacePage
        city={city}
        place={getaway}
        categoryName={
          categories.find((category) => category.slug === getaway.category)?.name ?? null
        }
        zoneName={
          getaway.zone ? (zones.find((zone) => zone.slug === getaway.zone)?.name ?? null) : null
        }
        nearby={[]}
        nearbyZones={{}}
      />
    </>
  );
}
