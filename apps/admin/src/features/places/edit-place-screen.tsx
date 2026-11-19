'use client';

import type { AdminPlace } from '@andavibe/shared';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ErrorNotice, Loading } from '../../components/status';
import { PlaceEditor } from './place-editor';
import { kindListHref } from './place-list-query';
import { useCatalogs } from './use-catalogs';
import { api } from '../../lib/client';
import { messages } from '../../lib/messages';

type PlaceState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; place: AdminPlace };

/**
 * The form with a place, getaway or stop as it was last saved: /{city}/lugares/{id} and
 * /{city}/escapadas/{id} (D-053).
 */
export function EditPlaceScreen({ listKind }: { listKind: 'place' | 'getaway' }) {
  const { city, id } = useParams<{ city: string; id: string }>();
  const justCreated = useSearchParams().get('guardado') === '1';
  const catalogs = useCatalogs(city);
  const [state, setState] = useState<PlaceState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: AdminPlace }>(
        `/v1/${encodeURIComponent(city)}/admin/places/${encodeURIComponent(id)}`,
      )
      .then(({ data }): PlaceState => ({ status: 'ready', place: data }))
      .catch((error: unknown): PlaceState => ({ status: 'error', error }))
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
        back={{
          href: kindListHref(city, listKind),
          label: messages.placeKinds[listKind].backToList,
        }}
      />
    );
  }
  if (catalogs.state.status === 'error') {
    return <ErrorNotice error={catalogs.state.error} onRetry={catalogs.reload} />;
  }
  if (state.status === 'loading' || catalogs.state.status === 'loading') return <Loading />;
  return (
    <PlaceEditor
      key={state.place.id}
      city={city}
      place={state.place}
      catalogs={catalogs.state.catalogs}
      initialNotice={justCreated ? messages.placeForm.saved : null}
    />
  );
}
