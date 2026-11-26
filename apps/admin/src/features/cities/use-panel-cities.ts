'use client';

import type { Me } from '@andavibe/shared';
import { useCallback, useEffect, useState } from 'react';
import { type PanelCity, panelCities } from '../../lib/access';
import { api } from '../../lib/client';

export type CitiesState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; cities: PanelCity[] };

interface PlatformCity {
  slug: string;
  name: string;
}

interface Page {
  data: PlatformCity[];
  page: { nextCursor: string | null };
}

/** Pages of 50 cities; the selector needs them all, so it follows the cursor. */
const BASE = '/v1/admin/tenants?limit=50';
/** A guard against a cursor that never ends: 2.000 cities is far beyond the pilot. */
const MAX_PAGES = 40;

/** Every city of the platform, following the pages of GET /v1/admin/tenants. */
export async function allPlatformCities(
  get: (path: string) => Promise<Page>,
): Promise<PlatformCity[]> {
  const cities: PlatformCity[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const path = cursor ? `${BASE}&cursor=${encodeURIComponent(cursor)}` : BASE;
    const { data, page: next } = await get(path);
    cities.push(...data);
    cursor = next.nextCursor;
    if (!cursor) break;
  }
  return cities;
}

/**
 * The cities this user can open. Members already have theirs in `me`; the superadmin acts
 * in every city, drafts included, so those are read from the platform list (D-050).
 */
export function usePanelCities(me: Me): { state: CitiesState; reload: () => void } {
  const [remote, setRemote] = useState<CitiesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!me.isSuperadmin) return;
    let current = true;
    void allPlatformCities((path) => api.get<Page>(path))
      .then((cities) => ({ status: 'ready', cities: panelCities(me, cities) }) as const)
      .catch((error: unknown) => ({ status: 'error', error }) as const)
      .then((next) => {
        if (current) setRemote(next);
      });
    return () => {
      current = false;
    };
  }, [me, attempt]);

  const reload = useCallback(() => {
    setRemote({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  const state: CitiesState = me.isSuperadmin
    ? remote
    : { status: 'ready', cities: panelCities(me, []) };
  return { state, reload };
}
