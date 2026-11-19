'use client';

import type { Me } from '@andavibe/shared';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ErrorNotice, Loading } from '../components/status';
import { SessionGate } from '../features/auth/session-gate';
import { CityList } from '../features/cities/city-list';
import { usePanelCities } from '../features/cities/use-panel-cities';

function CityChoice({ me }: { me: Me }) {
  const router = useRouter();
  const { state, reload } = usePanelCities(me);
  // With a single city there is nothing to choose (docs/04-pantallas.md).
  const only = state.status === 'ready' && state.cities.length === 1 ? state.cities[0] : null;

  useEffect(() => {
    if (only) router.replace(`/${only.slug}`);
  }, [only, router]);

  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  if (state.status === 'loading' || only) return <Loading />;
  return <CityList cities={state.cities} />;
}

/** /: choose a city. Only for sessions that passed two-factor. */
export default function HomePage() {
  return (
    <main>
      <SessionGate screen="panel">{(me) => (me ? <CityChoice me={me} /> : null)}</SessionGate>
    </main>
  );
}
