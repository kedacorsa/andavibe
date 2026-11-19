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

interface CityConfig {
  center: MapPoint;
  defaultZoom: number;
}

/** What the form needs from the city: its place categories, its zones and its map center. */
export function useCatalogs(city: string): { state: CatalogsState; reload: () => void } {
  const [state, setState] = useState<CatalogsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const base = `/v1/${encodeURIComponent(city)}`;
    void Promise.all([
      api.get<{ data: Option[] }>(`${base}/categories?kind=place&locale=es&limit=50`),
      api.get<{ data: Option[] }>(`${base}/zones?locale=es&limit=50`),
      api.get<{ data: CityConfig }>(base),
    ])
      .then(([categories, zones, config]): CatalogsState => ({
        status: 'ready',
        catalogs: {
          categories: categories.data,
          zones: zones.data,
          center: config.data.center,
          zoom: config.data.defaultZoom,
        },
      }))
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
