'use client';

import { SettingsScreen } from '../../../features/settings/settings-screen';
import { useCity } from '../../../features/shell/city-shell';

/** /{city}/ajustes: the settings of the city. Admin only. */
export default function SettingsPage() {
  const { city } = useCity();
  return <SettingsScreen city={city.slug} />;
}
