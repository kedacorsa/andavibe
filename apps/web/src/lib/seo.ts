import type { Locale, MediaOutput, PlaceDetail } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getPathname } from '../i18n/navigation';
import { routing } from '../i18n/routing';
import { siteUrl } from './config';
import { imageUrl } from './images';

// Every content page carries title, description, canonical link, hreflang between es and en,
// and Open Graph (docs/04-pantallas.md). Structured data is added by each page.

export type PageHref = Parameters<typeof getPathname>[0]['href'];

const OG_LOCALES: Record<Locale, string> = { es: 'es_CO', en: 'en_US' };

/** The width Open Graph previews ask for. */
const OG_IMAGE_WIDTH = 1200;

/** Full address of a page in a locale, such as https://andavibe.com/en/cali/places. */
export function absoluteUrl(href: PageHref, locale: Locale): string {
  return new URL(getPathname({ href, locale }), siteUrl()).href;
}

/** The address of the page in every locale, plus x-default for the default one. */
export function languageAlternates(href: PageHref): Record<string, string> {
  const languages: Record<string, string> = Object.fromEntries(
    routing.locales.map((locale) => [locale, absoluteUrl(href, locale)]),
  );
  languages['x-default'] = absoluteUrl(href, routing.defaultLocale);
  return languages;
}

export function pageMetadata({
  locale,
  href,
  title,
  description,
  image = null,
  type = 'website',
  index = true,
}: {
  locale: Locale;
  href: PageHref;
  title: string;
  description?: string | null;
  image?: MediaOutput | null;
  type?: 'website' | 'article';
  /** Search results and other pages without content of their own stay out of indexes. */
  index?: boolean;
}): Metadata {
  const url = absoluteUrl(href, locale);
  const preview = image ? imageUrl(image.publicId, OG_IMAGE_WIDTH) : null;
  return {
    title,
    description: description ?? undefined,
    alternates: { canonical: url, languages: languageAlternates(href) },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: {
      type,
      url,
      title,
      description: description ?? undefined,
      siteName: 'AndaVibe',
      locale: OG_LOCALES[locale],
      alternateLocale: routing.locales
        .filter((other) => other !== locale)
        .map((other) => OG_LOCALES[other]),
      images:
        image && preview
          ? [
              {
                url: preview,
                width: OG_IMAGE_WIDTH,
                height: Math.round((image.height / image.width) * OG_IMAGE_WIDTH),
                alt: image.alt ?? title,
              },
            ]
          : undefined,
    },
    twitter: { card: preview ? 'summary_large_image' : 'summary' },
  };
}

/**
 * A JSON-LD block, safe inside a script tag: `<` is escaped so no text from the content can
 * close the tag.
 */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
}

/** Structured data of a place or a getaway page. */
export function placeJsonLd(place: PlaceDetail, href: PageHref, locale: Locale): string {
  return jsonLd({
    '@type': 'TouristAttraction',
    name: place.name,
    description: place.summary ?? undefined,
    url: absoluteUrl(href, locale),
    inLanguage: locale,
    isAccessibleForFree: place.isFree,
    address: place.address ?? undefined,
    geo: { '@type': 'GeoCoordinates', latitude: place.location.lat, longitude: place.location.lng },
    image: place.media
      .map((photo) => imageUrl(photo.publicId, 1200))
      .filter((url): url is string => url !== null),
  });
}
