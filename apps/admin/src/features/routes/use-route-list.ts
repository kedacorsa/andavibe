'use client';

import type { AdminRouteSummary } from '@andavibe/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/client';
import type { PlaceFilters } from '../places/place-list-query';

interface Page {
  data: AdminRouteSummary[];
  page: { nextCursor: string | null };
}

export type RouteListState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | {
      status: 'ready';
      routes: AdminRouteSummary[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreError: unknown;
    };

const SEARCH_DELAY_MS = 300;

/** The path of the panel list of routes for these filters (docs/03-api.md). */
export function routeListPath(city: string, filters: PlaceFilters, cursor?: string): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (cursor) params.set('cursor', cursor);
  const query = params.toString();
  return `/v1/${encodeURIComponent(city)}/admin/routes${query ? `?${query}` : ''}`;
}

/** The routes of a city for the current filters, with "load more" paging. */
export function useRouteList(city: string, filters: PlaceFilters) {
  const [state, setState] = useState<RouteListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { status, q } = filters;

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    const timer = setTimeout(() => {
      void api
        .get<Page>(routeListPath(city, { status, q }))
        .then(({ data, page }): RouteListState => ({
          status: 'ready',
          routes: data,
          nextCursor: page.nextCursor,
          loadingMore: false,
          moreError: null,
        }))
        .catch((error: unknown): RouteListState => ({ status: 'error', error }))
        .then((next) => {
          if (current) setState(next);
        });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [city, status, q, attempt]);

  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (state.status !== 'ready' || !state.nextCursor || state.loadingMore) return;
    const shown = state;
    setState({ ...shown, loadingMore: true, moreError: null });
    void api
      .get<Page>(routeListPath(city, { status, q }, shown.nextCursor ?? undefined))
      .then(({ data, page }): RouteListState => ({
        status: 'ready',
        routes: [...shown.routes, ...data],
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null,
      }))
      .catch((error: unknown): RouteListState => ({
        ...shown,
        loadingMore: false,
        moreError: error,
      }))
      .then(setState);
  }, [city, status, q, state]);

  return { state, reload, loadMore };
}
