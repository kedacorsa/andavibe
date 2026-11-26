'use client';

import type { AdminRoute } from '@andavibe/shared';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNotice, Loading } from '../../../../components/status';
import { useCatalogs } from '../../../../features/places/use-catalogs';
import { RouteEditor } from '../../../../features/routes/route-editor';
import { api } from '../../../../lib/client';
import { messages } from '../../../../lib/messages';

type RouteState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; route: AdminRoute };

/** /{city}/rutas/{id}: the route editor with the route as it was last saved. */
export default function EditRoutePage() {
  const { city, id } = useParams<{ city: string; id: string }>();
  const justCreated = useSearchParams().get('guardado') === '1';
  const catalogs = useCatalogs(city);
  const [state, setState] = useState<RouteState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: AdminRoute }>(
        `/v1/${encodeURIComponent(city)}/admin/routes/${encodeURIComponent(id)}`,
      )
      .then(({ data }): RouteState => ({ status: 'ready', route: data }))
      .catch((error: unknown): RouteState => ({ status: 'error', error }))
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [city, id, attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  if (state.status === 'error') {
    return (
      <ErrorNotice
        error={state.error}
        onRetry={reload}
        back={{ href: `/${city}/rutas`, label: messages.routeForm.backToList }}
      />
    );
  }
  if (catalogs.state.status === 'error') {
    return <ErrorNotice error={catalogs.state.error} onRetry={catalogs.reload} />;
  }
  if (state.status === 'loading' || catalogs.state.status === 'loading') return <Loading />;
  return (
    <RouteEditor
      key={state.route.id}
      city={city}
      route={state.route}
      center={catalogs.state.catalogs.center}
      zoom={catalogs.state.catalogs.zoom}
      initialNotice={justCreated ? messages.placeForm.saved : null}
    />
  );
}
