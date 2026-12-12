'use client';

import type { Me } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { getPathname, useRouter } from '../../i18n/navigation';
import type { PageHref } from '../../lib/seo';
import { useSession } from '../../lib/session';

/**
 * Shows its content to a signed-in visitor; anyone else goes to sign in and comes back to
 * `here` (docs/04-pantallas.md). Only a convenience: the API decides what each one can do.
 */
export function RequireSession({
  here,
  children,
}: {
  here: PageHref;
  children: (me: Me) => ReactNode;
}) {
  const t = useTranslations('account');
  const locale = useLocale();
  const router = useRouter();
  const { state } = useSession();
  const signedOut = state.status === 'ready' && !state.me;

  useEffect(() => {
    if (!signedOut) return;
    router.replace({ pathname: '/login', query: { next: getPathname({ href: here, locale }) } });
  }, [signedOut, router, here, locale]);

  if (state.status === 'loading' || !state.me) return <p role="status">{t('loading')}</p>;
  return children(state.me);
}
