'use client';

import { useParams } from 'next/navigation';
import { ErrorNotice, Loading } from '../../../../components/status';
import { useCatalogs } from '../../../../features/places/use-catalogs';
import { RouteEditor } from '../../../../features/routes/route-editor';

/** /{city}/rutas/nueva: the empty form. The first save creates the draft. */
export default function NewRoutePage() {
  const { city } = useParams<{ city: string }>();
  const { state, reload } = useCatalogs(city);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  return (
    <RouteEditor
      city={city}
      route={null}
      center={state.catalogs.center}
      zoom={state.catalogs.zoom}
    />
  );
}
