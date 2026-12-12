'use client';

import { useParams, useSelectedLayoutSegments } from 'next/navigation';
import type { AppPathname } from './routing';

/**
 * The current page as its key in the routing, with its params. It comes from the folders, not
 * from the address: a cached page is built at its internal address, so reading the pathname
 * gives one value on the server and another in the browser (D-089).
 */
export function usePage(): { pathname: AppPathname; params: Record<string, string> } {
  const { city, slug } = useParams<{ city?: string; slug?: string }>();
  const section = useSelectedLayoutSegments().find((segment) => !segment.startsWith('('));
  const pathname = [
    city ? '/[city]' : '',
    section ? `/${section}` : '',
    slug ? '/[slug]' : '',
  ].join('');
  return {
    pathname: (pathname || '/') as AppPathname,
    params: { ...(city ? { city } : {}), ...(slug ? { slug } : {}) },
  };
}
