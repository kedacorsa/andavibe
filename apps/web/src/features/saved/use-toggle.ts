'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useSession } from '../../lib/session';
import { load, snapshotOf, subscribe, toggle as toggleTarget } from './toggle-store';

/**
 * The saved or visited state of one target, asked in the browser once the visitor is known to
 * be signed in (D-080). Every button of the same target shares it (see toggle-store).
 */
export function useToggle(path: string, field: 'saved' | 'visited') {
  const { state: session } = useSession();
  const me = session.status === 'ready' ? session.me : null;
  // Keyed by user too, so signing in as someone else never shows the last one's state.
  const key = `${me?.id ?? 'anonymous'}:${path}`;
  const snapshot = useSyncExternalStore(
    useCallback((listener: () => void) => subscribe(key, listener), [key]),
    () => snapshotOf(key),
    () => snapshotOf(key),
  );

  useEffect(() => {
    if (me) void load(key, path, field);
  }, [me, key, path, field]);

  const toggle = useCallback(() => toggleTarget(key, path), [key, path]);

  return { session: session.status, signedIn: me !== null, ...snapshot, toggle };
}
