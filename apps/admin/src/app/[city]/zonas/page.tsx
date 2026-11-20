'use client';

import { useCity } from '../../../features/shell/city-shell';
import { ZonesScreen } from '../../../features/zones/zones-screen';

/** /{city}/zonas: the zones of the city. Admin only; the API answers 403 to anyone else. */
export default function ZonesPage() {
  const { city } = useCity();
  return <ZonesScreen city={city.slug} />;
}
