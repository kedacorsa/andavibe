import type { ReactNode } from 'react';
import { CityShell } from '../../../components/city-shell';
import { requireCity } from '../../../lib/city';

/** Every page of a city, in its frame. */
export default async function CityLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ city: string }>;
}) {
  const { city } = await params;
  return <CityShell config={await requireCity(city)}>{children}</CityShell>;
}
