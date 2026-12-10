import { slugSchema } from '@andavibe/shared';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getCity } from './api';

/**
 * The city of the path, or the not-found page. Cached per request, so the layout and the
 * page share one call.
 */
export const requireCity = cache(async (slug: string) => {
  if (!slugSchema.safeParse(slug).success) notFound();
  const city = await getCity(slug);
  if (!city) notFound();
  return city;
});
