import type { Locale, PlaceSummary } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { EmptyNote } from '../../../../components/section';
import { CityMap } from '../../../../features/map/city-map';
import type { MapPin } from '../../../../features/map/map-pin';
import { getPathname } from '../../../../i18n/navigation';
import { listAllPlaces } from '../../../../lib/api';
import { requireCity } from '../../../../lib/city';
import { pageMetadata } from '../../../../lib/seo';

// Map data: 10 minutes, and on publish (docs/04-pantallas.md).
export const revalidate = 600;

type Params = Promise<{ locale: Locale; city: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/map', params: { city } },
    title: t('mapTitle', { city: config.name }),
    description: t('mapDescription', { city: config.name }),
  });
}

function toPin(city: string, locale: Locale, place: PlaceSummary): MapPin {
  const getaway = place.kind === 'getaway';
  return {
    slug: place.slug,
    name: place.name,
    layer: getaway ? 'getaway' : 'place',
    lat: place.location.lat,
    lng: place.location.lng,
    href: getPathname({
      href: {
        pathname: getaway ? '/[city]/getaways/[slug]' : '/[city]/places/[slug]',
        params: { city, slug: place.slug },
      },
      locale,
    }),
  };
}

/** Places and getaways of the city on one map; events join in sprint 6. */
export default async function MapRoute({ params }: { params: Params }) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations('mapPage');
  const types = await getTranslations('search.types');
  const [places, getaways] = await Promise.all([
    listAllPlaces(city, locale, 'place'),
    listAllPlaces(city, locale, 'getaway'),
  ]);
  const pins = [...places, ...getaways].map((place) => toPin(city, locale, place));

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <h1 className="mb-4 font-heading text-3xl md:text-4xl">
        {t('title', { city: config.name })}
      </h1>
      {pins.length === 0 ? (
        <EmptyNote>{t('empty')}</EmptyNote>
      ) : (
        <>
          <CityMap
            center={config.center}
            zoom={config.defaultZoom}
            pins={pins}
            label={t('title', { city: config.name })}
          />
          <details className="mt-6 rounded-2xl border border-dark/10 bg-white p-4">
            <summary className="cursor-pointer font-medium">{t('list')}</summary>
            <ul className="mt-3 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {pins.map((pin) => (
                <li key={`${pin.layer}-${pin.slug}`}>
                  <a href={pin.href} className="underline-offset-4 hover:underline">
                    {pin.name}
                  </a>{' '}
                  <span className="text-sm text-dark/80">{types(pin.layer)}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
