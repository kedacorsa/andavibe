'use client';

import { MediaScreen } from '../../../features/media/media-screen';
import { useCity } from '../../../features/shell/city-shell';

/** /{city}/medios: the library of the city, for editor and up. */
export default function MediaPage() {
  const { city, me } = useCity();
  return <MediaScreen city={city.slug} role={city.role} userId={me.id} />;
}
