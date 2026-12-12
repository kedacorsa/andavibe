import type { Locale } from '@andavibe/shared';
import { PlacesRoute, placesMetadata } from '../list-route';

// Lists: 10 minutes, and on publish (docs/08-escalabilidad.md).
export const revalidate = 600;

type Params = Promise<{ locale: Locale; city: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export const generateMetadata = placesMetadata;

export default function Page({ params }: { params: Params }) {
  return <PlacesRoute params={params} filters={{}} />;
}
