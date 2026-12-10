import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { HomeHero } from '../../../features/home/home-hero';
import { HomeSections } from '../../../features/home/home-sections';
import { type Locale } from '@andavibe/shared';
import { getZones, listPlaces, listRoutes } from '../../../lib/api';
import { requireCity } from '../../../lib/city';

// Home and lists: 10 minutes, and on publish (docs/08-escalabilidad.md).
export const revalidate = 600;

type Params = Promise<{ locale: Locale; city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return {
    title: t('cityTitle', { city: config.name }),
    description: t('cityDescription', { city: config.name }),
  };
}

/** City home, in the order of docs/04-pantallas.md: icons, agenda, routes, getaways. */
export default async function CityHome({ params }: { params: Params }) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const [iconic, routes, getaways, zones] = await Promise.all([
    listPlaces(city, locale, { iconic: true, limit: 8 }),
    listRoutes(city, locale, 4),
    listPlaces(city, locale, { kind: 'getaway', limit: 4 }),
    getZones(city, locale),
  ]);
  const zoneNames = Object.fromEntries(zones.map((zone) => [zone.slug, zone.name]));

  return (
    <>
      <HomeHero city={city} cityName={config.name} cover={iconic[0]?.cover ?? null} />
      <HomeSections
        city={city}
        cityName={config.name}
        iconic={iconic}
        routes={routes}
        getaways={getaways}
        zoneNames={zoneNames}
      />
    </>
  );
}
