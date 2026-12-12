import type { Locale } from '@andavibe/shared';
import { notFound } from 'next/navigation';
import { parseListSegment } from '../../../../../../../lib/list-address';
import { PlacesRoute, placesMetadata } from '../../../list-route';

// The list with filters or a cursor; the proxy leads here (D-089).
export const revalidate = 600;

type Params = Promise<{ locale: Locale; city: string; query: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export const generateMetadata = placesMetadata;

export default async function Page({ params }: { params: Params }) {
  const filters = parseListSegment((await params).query);
  if (!filters) notFound();
  return <PlacesRoute params={params} filters={filters} />;
}
