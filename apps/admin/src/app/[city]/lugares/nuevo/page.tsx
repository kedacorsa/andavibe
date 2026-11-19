'use client';

import { useParams } from 'next/navigation';
import { ErrorNotice, Loading } from '../../../../components/status';
import { PlaceEditor } from '../../../../features/places/place-editor';
import { useCatalogs } from '../../../../features/places/use-catalogs';

/** /{city}/lugares/nuevo: the empty form. The first save creates the draft. */
export default function NewPlacePage() {
  const { city } = useParams<{ city: string }>();
  const { state, reload } = useCatalogs(city);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  return <PlaceEditor city={city} place={null} catalogs={state.catalogs} />;
}
