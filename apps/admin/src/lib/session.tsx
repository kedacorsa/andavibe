'use client';

import type { Me } from '@andavibe/shared';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError } from './api';
import { api } from './client';

export type SessionState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  /** `me` is null when nobody is signed in. */
  | { status: 'ready'; me: Me | null };

interface SessionValue {
  state: SessionState;
  /** After sign-in, the two-factor code or sign-out, which already answer with the user. */
  setMe: (me: Me | null) => void;
  reload: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/** Asks the API who is signed in, once, and shares the answer with every screen. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void api
      .get<{ data: Me }>('/v1/me')
      .then(({ data }) => ({ status: 'ready', me: data }) as const)
      .catch((error: unknown) =>
        error instanceof ApiError && error.status === 401
          ? ({ status: 'ready', me: null } as const)
          : ({ status: 'error', error } as const),
      )
      .then((next) => {
        if (current) setState(next);
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  const setMe = useCallback((me: Me | null) => {
    setState({ status: 'ready', me });
  }, []);
  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return <SessionContext value={{ state, setMe, reload }}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider above it');
  return value;
}
