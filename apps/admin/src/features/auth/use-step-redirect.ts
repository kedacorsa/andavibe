'use client';

import type { Me } from '@andavibe/shared';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { type Step, stepFor } from '../../lib/access';
import { useSession } from '../../lib/session';

const SCREEN_OF: Record<Exclude<Step, 'no-access'>, string> = {
  login: '/ingresar',
  verify: '/ingresar/verificar',
  panel: '/',
};

/**
 * Keeps each screen for the visitors it is meant for: anyone at another step of the way
 * in is sent to their own screen. Returns the user once this screen is theirs, and
 * `'no-access'` for a signed-in account without a panel role, which every screen shows
 * the same way. Comfort only: the API decides who gets in (docs/05-permisos.md).
 */
export function useStepRedirect(screen: Step): {
  me: Me | null;
  ready: boolean;
  step: Step | null;
} {
  const router = useRouter();
  const { state } = useSession();
  const step = state.status === 'ready' ? stepFor(state.me) : null;

  useEffect(() => {
    if (step !== null && step !== screen && step !== 'no-access') router.replace(SCREEN_OF[step]);
  }, [router, screen, step]);

  return {
    me: state.status === 'ready' ? state.me : null,
    ready: step === screen,
    step,
  };
}
