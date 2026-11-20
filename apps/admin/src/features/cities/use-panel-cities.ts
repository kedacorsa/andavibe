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
    void api
      .get<{ data: PlatformCity[] }>('/v1/admin/tenants?limit=100')
      .then(({ data }) => ({ status: 'ready', cities: panelCities(me, data) }) as const)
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
