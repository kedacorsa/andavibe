import { type Locale, slugSchema } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { RoutePage } from '../../../../../features/routes/route-page';
import { getRoute } from '../../../../../lib/api';
import { requireCity } from '../../../../../lib/city';
import { imageUrl } from '../../../../../lib/images';
import { absoluteUrl, jsonLd, pageMetadata } from '../../../../../lib/seo';

// A route page: one hour, and right away when it is edited (docs/04-pantallas.md).
export const revalidate = 3600;

type Params = Promise<{ locale: Locale; city: string; slug: string }>;

const loadRoute = cache(async (city: string, slug: string, locale: Locale) => {
  if (!slugSchema.safeParse(slug).success) notFound();
  const route = await getRoute(city, slug, locale);
  if (!route) notFound();
  return route;
});

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city, slug } = await params;
  const [config, route] = await Promise.all([requireCity(city), loadRoute(city, slug, locale)]);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/routes/[slug]', params: { city, slug } },
    title: t('routeTitle', { name: route.name, city: config.name }),
    description: route.summary,
    image: route.cover,
    type: 'article',
  });
}

export default async function RouteDetailRoute({ params }: { params: Params }) {
  const { locale, city, slug } = await params;
  await requireCity(city);
  const route = await loadRoute(city, slug, locale);
  const cover = route.cover ? imageUrl(route.cover.publicId, 1200) : null;
  const structured = jsonLd({
    '@type': 'TouristTrip',
    name: route.name,
    description: route.summary ?? undefined,
    url: absoluteUrl({ pathname: '/[city]/routes/[slug]', params: { city, slug } }, locale),
    inLanguage: locale,
    image: cover ?? undefined,
    itinerary: {
      '@type': 'ItemList',
      itemListElement: route.stops.map((stop, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'TouristAttraction',
          name: stop.place.name,
          url: absoluteUrl(
            {
              pathname:
                stop.place.kind === 'getaway' ? '/[city]/getaways/[slug]' : '/[city]/places/[slug]',
              params: { city, slug: stop.place.slug },
            },
            locale,
          ),
        },
      })),
    },
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
      <RoutePage city={city} route={route} />
    </>
  );
}
