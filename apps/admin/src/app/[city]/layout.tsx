'use client';

import { useParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { SessionGate } from '../../features/auth/session-gate';
import { CityShell } from '../../features/shell/city-shell';

/** Every screen under /{city}: a session that passed two-factor, inside the city frame. */
export default function CityLayout({ children }: { children: ReactNode }) {
  const { city } = useParams<{ city: string }>();
  return (
    <SessionGate screen="panel">
      {(me) =>
        me ? (
          <CityShell me={me} slug={city}>
            {children}
          </CityShell>
        ) : null
      }
    </SessionGate>
  );
}
