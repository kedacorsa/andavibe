import type { Locale } from '@andavibe/shared';
import { RoutesRoute, routesMetadata } from '../list-route';

// Routes: one hour, and on publish (docs/04-pantallas.md).
export const revalidate = 3600;

type Params = Promise<{ locale: Locale; city: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export const generateMetadata = routesMetadata;

export default function Page({ params }: { params: Params }) {
  return <RoutesRoute params={params} />;
}
