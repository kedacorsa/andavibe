'use client';

import type { Me } from '@andavibe/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, type ReactNode, useContext } from 'react';
import { ErrorNotice, Loading, Notice } from '../../components/status';
import { api } from '../../lib/client';
import { messages } from '../../lib/messages';
import type { PanelCity } from '../../lib/access';
import { useSession } from '../../lib/session';
import { usePanelCities } from '../cities/use-panel-cities';
import { PanelNav } from './panel-nav';

/** The city on screen and who is looking at it, for the screens that adapt to the role. */
const CityContext = createContext<{ city: PanelCity; me: Me } | null>(null);

export function useCity(): { city: PanelCity; me: Me } {
  const value = useContext(CityContext);
  if (!value) throw new Error('useCity needs the CityShell above it');
  return value;
}

/**
 * The frame of every screen under /{city}: checks that the user has that city, then draws
 * the header and the screen. A city the user does not have looks the same as one that does
 * not exist, as in the API.
 */
export function CityShell({ me, slug, children }: { me: Me; slug: string; children: ReactNode }) {
  const pathname = usePathname();
  const { setMe } = useSession();
  const { state, reload } = usePanelCities(me);

  if (state.status === 'error') return <ErrorNotice error={state.error} onRetry={reload} />;
  if (state.status === 'loading') return <Loading />;

  const city = state.cities.find((candidate) => candidate.slug === slug);
  if (!city) {
    return (
      <Notice
        title={messages.city.notFoundTitle}
        action={
          <Link href="/" className="underline">
            {messages.city.backToCities}
          </Link>
        }
      >
        {messages.city.notFoundBody}
      </Notice>
    );
  }

  const signOut = () => {
    void api.post('/v1/auth/logout').finally(() => {
      setMe(null);
    });
  };

  return (
    <>
      <PanelNav
        city={city}
        canChangeCity={state.cities.length > 1}
        userName={me.name}
        currentPath={pathname}
        onSignOut={signOut}
      />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <CityContext value={{ city, me }}>{children}</CityContext>
      </main>
    </>
  );
}
