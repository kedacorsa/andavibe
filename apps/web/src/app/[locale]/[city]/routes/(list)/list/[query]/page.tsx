import type { Locale } from '@andavibe/shared';
import { notFound } from 'next/navigation';
import { parseListSegment } from '../../../../../../../lib/list-address';
import { RoutesRoute, routesMetadata } from '../../../list-route';

// The list with a cursor; the proxy leads here (D-089).
export const revalidate = 3600;

type Params = Promise<{ locale: Locale; city: string; query: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export const generateMetadata = routesMetadata;

export default async function Page({ params }: { params: Params }) {
  const filters = parseListSegment((await params).query);
  if (!filters) notFound();
  return <RoutesRoute params={params} cursor={filters.cursor} />;
}
