'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/browser-api';
import { useSession } from '../../lib/session';

export type ToggleState = 'unknown' | 'on' | 'off';

/**
 * The saved or visited state of one target, asked in the browser once the visitor is known to
 * be signed in (D-080). A change shows at once and goes back if the API refuses it. `changed`
 * is the visitor's last change that went through, for the screen reader announcement.
 */
export function useToggle(path: string, field: 'saved' | 'visited') {
  const { state: session } = useSession();
  const signedIn = session.status === 'ready' && session.me !== null;
  const [state, setState] = useState<ToggleState>('unknown');
  const [changed, setChanged] = useState<'on' | 'off' | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    void api
      .get<{ data: Partial<Record<'saved' | 'visited', boolean>> }>(path)
      .then(({ data }) => {
        if (current) setState(data[field] === true ? 'on' : 'off');
      })
      .catch(() => {
        if (current) setState('off');
      });
    return () => {
      current = false;
    };
  }, [path, field, signedIn]);

  const toggle = useCallback(async () => {
    const next = state === 'on' ? 'off' : 'on';
    setState(next);
    setFailed(false);
    setChanged(null);
    try {
      if (next === 'on') await api.put(path, {});
      else await api.delete(path);
      setChanged(next);
    } catch {
      setState(next === 'on' ? 'off' : 'on');
      setFailed(true);
    }
  }, [path, state]);

  return { session: session.status, signedIn, state, changed, failed, toggle };
}
