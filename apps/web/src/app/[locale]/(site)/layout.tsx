import type { ReactNode } from 'react';
import { CityShell } from '../../../components/city-shell';
import { requireCity } from '../../../lib/city';
import { DEFAULT_CITY } from '../../../lib/config';

/**
 * Pages without a city (account, about, privacy, terms) use the frame of the pilot city, so
 * the visitor keeps the same navigation. With more cities this becomes the visitor's city.
 */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  return <CityShell config={await requireCity(DEFAULT_CITY)}>{children}</CityShell>;
}
