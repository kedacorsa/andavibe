import { LOCALES } from '@andavibe/shared';
import type { MetadataRoute } from 'next';
import { listCities } from '../lib/api';
import { siteUrl } from '../lib/config';

export const revalidate = 3600;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const cities = await listCities();
  const base = siteUrl();
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: cities.flatMap((city) =>
      LOCALES.filter((locale) => city.locales.includes(locale)).map(
        (locale) => `${base}/sitemap/${city.slug}-${locale}.xml`,
      ),
    ),
  };
}
