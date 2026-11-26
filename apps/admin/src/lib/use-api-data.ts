'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from './client';

export type DataState<T> =
  { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'ready'; data: T };

/** One GET of the API with its loading and error states, and a way to read it again. */
export function useApiData<T>(path: string): {
  state: DataState<T>;
  reload: () => void;
  /** Shows what a write answered, without asking again. */
  replace: (data: T) => void;
} {
  const [state, setState] = useState<DataState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: T }>(path)
      .then(({ data }): DataState<T> => ({ status: 'ready', data }))
      .catch((error: unknown): DataState<T> => ({ status: 'error', error }))
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [path, attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);
  const replace = useCallback((data: T) => {
    setState({ status: 'ready', data });
  }, []);

  return { state, reload, replace };
}

export type PagedState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | {
      status: 'ready';
      items: T[];
      nextCursor: string | null;
      loadingMore: boolean;
      /** A failed "load more" keeps what is already shown. */
      moreError: unknown;
    };

/** A paged list of the API, newest first, with "load more". `path` has no cursor yet. */
export function usePagedList<T>(path: string): {
  state: PagedState<T>;
  reload: () => void;
  loadMore: () => void;
} {
  const [state, setState] = useState<PagedState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const withCursor = (cursor: string) =>
    `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(cursor)}`;

  useEffect(() => {
    let current = true;
    setState({ status: 'loading' });
    void api
      .get<{ data: T[]; page: { nextCursor: string | null } }>(path)
      .then(({ data, page }): PagedState<T> => ({
        status: 'ready',
        items: data,
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null,
      }))
      .catch((error: unknown): PagedState<T> => ({ status: 'error', error }))
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [path, attempt]);

  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const loadMore = () => {
    if (state.status !== 'ready' || !state.nextCursor || state.loadingMore) return;
    const shown = state;
    setState({ ...shown, loadingMore: true, moreError: null });
    void api
      .get<{ data: T[]; page: { nextCursor: string | null } }>(withCursor(shown.nextCursor ?? ''))
      .then(({ data, page }): PagedState<T> => ({
        status: 'ready',
        items: [...shown.items, ...data],
        nextCursor: page.nextCursor,
        loadingMore: false,
        moreError: null,
      }))
      .catch((error: unknown): PagedState<T> => ({
        ...shown,
        loadingMore: false,
        moreError: error,
      }))
      .then(setState);
  };

  return { state, reload, loadMore };
}
