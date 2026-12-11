'use client';

import type { Me } from '@andavibe/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, api } from './browser-api';

/** `me` is null when nobody is signed in. A failed check counts as signed out. */
export type SessionState = { status: 'loading' } | { status: 'ready'; me: Me | null };

interface SessionValue {
  state: SessionState;
  /** After sign-in, sign-up or sign-out, which already know the answer. */
  setMe: (me: Me | null) => void;
  /** Asks again, after a change made elsewhere, such as confirming the email. */
  refresh: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Asks the API who is signed in, from the browser and once per visit. Content pages never read
 * the session on the server, so they are served from the same cache with or without one
 * (docs/04-pantallas.md).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: Me }>('/v1/me')
      .then(({ data }) => data)
      .catch((error: unknown) => {
        if (!(error instanceof ApiError)) throw error;
        return null;
      })
      .then((me) => {
        if (current) setState({ status: 'ready', me });
      });
    return () => {
      current = false;
    };
  }, [round]);

  const setMe = useCallback((me: Me | null) => {
    setState({ status: 'ready', me });
  }, []);

  const refresh = useCallback(() => {
    setRound((count) => count + 1);
  }, []);

  return <SessionContext value={{ state, setMe, refresh }}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider above it');
  return value;
}
