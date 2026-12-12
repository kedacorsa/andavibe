import type { Locale } from '@andavibe/shared';
import { GetawaysRoute, getawaysMetadata } from '../list-route';

// Getaways: one hour, and on publish (docs/04-pantallas.md).
export const revalidate = 3600;

type Params = Promise<{ locale: Locale; city: string }>;

/** No page at build time: each one is generated on its first visit and cached (D-089). */
export function generateStaticParams() {
  return [];
}

export const generateMetadata = getawaysMetadata;

export default function Page({ params }: { params: Params }) {
  return <GetawaysRoute params={params} />;
}
