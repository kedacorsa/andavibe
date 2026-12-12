import { type Locale, LOCALES } from '@andavibe/shared';
import type { MetadataRoute } from 'next';
import { listAllPlaces, listAllRoutes, listCities } from '../lib/api';
import { absoluteUrl, languageAlternates, type PageHref } from '../lib/seo';

// One sitemap per city and language (docs/04-pantallas.md): /sitemap/cali-es.xml. Each entry
// names its other languages, so search engines pair /es/ and /en/ pages.

export const revalidate = 3600;

const ID = /^(?<city>[a-z0-9]+(?:-[a-z0-9]+)*)-(?<locale>[a-z]{2})$/;

export async function generateSitemaps() {
  const cities = await listCities();
  return cities.flatMap((city) => city.locales.map((locale) => ({ id: `${city.slug}-${locale}` })));
}

function entry(href: PageHref, locale: Locale, priority: number): MetadataRoute.Sitemap[number] {
  return {
    url: absoluteUrl(href, locale),
    priority,
    alternates: { languages: languageAlternates(href) },
  };
}

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const match = ID.exec(await props.id)?.groups;
  const locale = LOCALES.find((candidate) => candidate === match?.locale);
  if (!match?.city || !locale) return [];
  const city = match.city;
  const [places, getaways, routes] = await Promise.all([
    listAllPlaces(city, locale, 'place'),
    listAllPlaces(city, locale, 'getaway'),
    listAllRoutes(city, locale),
  ]);

  return [
    entry({ pathname: '/[city]', params: { city } }, locale, 1),
    entry({ pathname: '/[city]/places', params: { city } }, locale, 0.8),
    entry({ pathname: '/[city]/routes', params: { city } }, locale, 0.8),
    entry({ pathname: '/[city]/getaways', params: { city } }, locale, 0.8),
    entry({ pathname: '/[city]/map', params: { city } }, locale, 0.5),
    ...places.map((place) =>
      entry({ pathname: '/[city]/places/[slug]', params: { city, slug: place.slug } }, locale, 0.7),
    ),
    ...routes.map((route) =>
      entry({ pathname: '/[city]/routes/[slug]', params: { city, slug: route.slug } }, locale, 0.7),
    ),
    ...getaways.map((getaway) =>
      entry(
        { pathname: '/[city]/getaways/[slug]', params: { city, slug: getaway.slug } },
        locale,
        0.6,
      ),
    ),
  ];
}
