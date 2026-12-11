import { type Locale, slugSchema } from '@andavibe/shared';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { getPathname } from '../i18n/navigation';
import { getPlace } from './api';

/** Getaways have their own page; places and route stops share the places one. */
const PAGE = {
  place: '/[city]/places/[slug]',
  stop: '/[city]/places/[slug]',
  getaway: '/[city]/getaways/[slug]',
} as const;

/**
 * A place or a getaway for its page, or the not-found page. Places and getaways come from the
 * same endpoint; one opened under the other's address moves to its own for good, so each has
 * one address. Cached per request: metadata and page share one call.
 */
export const loadPlace = cache(
  async (city: string, slug: string, locale: Locale, page: 'place' | 'getaway') => {
    if (!slugSchema.safeParse(slug).success) notFound();
    const place = await getPlace(city, slug, locale);
    if (!place) notFound();
    if (PAGE[place.kind] !== PAGE[page]) {
      permanentRedirect(
        getPathname({ href: { pathname: PAGE[place.kind], params: { city, slug } }, locale }),
      );
    }
    return place;
  },
);
