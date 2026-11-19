'use client';

import type { AdminPlaceSummary, PlaceKind } from '@andavibe/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/client';
import { type PlaceFilters, placeListPath } from './place-list-query';

interface Page {
  data: AdminPlaceSummary[];
  page: { nextCursor: string | null };
}

export type PlaceListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | {
      status: 'ready';
      places: AdminPlaceSummary[];
      nextCursor: string | null;
      loadingMore: boolean;
      /** A failed "load more" keeps the places already shown. */
      moreError: unknown;
    };

const SEARCH_DELAY_MS = 300;

/** The places or getaways of a city for the current filters, with "load more" paging. */
export function usePlaceList(city: string, filters: PlaceFilters, kind: PlaceKind = 'place') {
  const [state, setState] = useState<PlaceListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { status, q } = filters;

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    // Waits for a pause in typing before asking, so each key is not a request.
    const timer = setTimeout(() => {
      void api
        .get<Page>(placeListPath(city, { status, q }, undefined, kind))
        .then(({ data, page }): PlaceListState => ({
          status: 'ready',
          places: data,
          nextCursor: page.nextCursor,
          loadingMore: false,
          moreError: null,
        }))
        .catch((error: unknown): PlaceListState => ({ status: 'error', error }))
        .then((next) => {
          if (current) setState(next);
        });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [city, status, q, kind, attempt]);

  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (state.status !== 'ready' || !state.nextCursor || state.loadingMore) return;
    const shown = state;
    setState({ ...shown, loadingMore: true, moreError: null });
    void api
      .get<Page>(placeListPath(city, { status, q }, shown.nextCursor ?? undefined, kind))
      .then(({ data, page }): PlaceListState => ({
        status: 'ready',
        places: [...shown.places, ...data],
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null,
      }))
      .catch((error: unknown): PlaceListState => ({
        ...shown,
        loadingMore: false,
        moreError: error,
      }))
      .then(setState);
  }, [city, status, q, kind, state]);

  return { state, reload, loadMore };
}
