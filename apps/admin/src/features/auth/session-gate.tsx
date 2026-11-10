'use client';

import type { Me } from '@andavibe/shared';
import type { ReactNode } from 'react';
import { Button } from '../../components/button';
import { ErrorNotice, Loading, Notice } from '../../components/status';
import type { Step } from '../../lib/access';
import { api } from '../../lib/client';
import { messages } from '../../lib/messages';
import { useSession } from '../../lib/session';
import { useStepRedirect } from './use-step-redirect';

/**
 * Wraps a screen that belongs to one step of the way in. Shows loading and error states
 * while the session is unknown, the "no access" notice to accounts without a panel role,
 * and the screen itself only to the visitors it is for.
 */
export function SessionGate({
  screen,
  children,
}: {
  screen: Step;
  children: (me: Me | null) => ReactNode;
}) {
  const { state, reload, setMe } = useSession();
  const { me, ready, step } = useStepRedirect(screen);

  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  if (step === 'no-access') {
    const signOut = () => {
      void api.post('/v1/auth/logout').finally(() => {
        setMe(null);
      });
    };
    return (
      <Notice
        title={messages.noAccess.title}
        action={
          <Button variant="plain" onClick={signOut}>
            {messages.common.signOut}
          </Button>
        }
      >
        {messages.noAccess.body}
      </Notice>
    );
  }
  if (!ready) return <Loading />;
  return <>{children(me)}</>;
}
