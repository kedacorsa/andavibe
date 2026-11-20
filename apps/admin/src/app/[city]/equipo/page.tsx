'use client';

import { useCity } from '../../../features/shell/city-shell';
import { TeamScreen } from '../../../features/team/team-screen';

/** /{city}/equipo: the team of the city. Admin only; the API answers 403 to anyone else. */
export default function TeamPage() {
  const { city, me } = useCity();
  return <TeamScreen city={city.slug} myUserId={me.id} />;
}
