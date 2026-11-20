'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/client';
import type { MapPoint } from './location-map';
import type { Option } from './place-fields';

export interface Catalogs {
  categories: Option[];
  zones: Option[];
  center: MapPoint;
  zoom: number;
}

export type CatalogsState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; catalogs: Catalogs };

/**
 * What the forms need from the city: its place categories, its zones and its map center.
 * One panel endpoint, so it also works in a city still in draft (D-058).
 */
export function useCatalogs(city: string): { state: CatalogsState; reload: () => void } {
  const [state, setState] = useState<CatalogsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: Catalogs }>(`/v1/${encodeURIComponent(city)}/admin/catalogs`)
      .then(({ data }): CatalogsState => ({ status: 'ready', catalogs: data }))
      .catch((error: unknown): CatalogsState => ({ status: 'error', error }))
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [city, attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, reload };
}
