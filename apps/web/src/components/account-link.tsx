'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { Link } from '../i18n/navigation';
import { returnPathOf } from '../lib/next-path';
import { useSession } from '../lib/session';
import { Icon } from './icon';

/** "Ingresar" or "Mi cuenta", from GET /v1/me asked in the browser (docs/04-pantallas.md). */
export function AccountLink() {
  const t = useTranslations('nav');
  const { state } = useSession();
  const pathname = usePathname();
  // Same size while it loads, so the header does not jump.
  if (state.status === 'loading') return <span className="inline-block h-9 w-9" aria-hidden />;
  if (state.me) {
    return (
      <Link href="/account" aria-label={t('account')} className="rounded-full p-2 hover:bg-dark/10">
        <Icon name="user" />
      </Link>
    );
  }
  const next = returnPathOf(pathname);
  return (
    <Link
      href={{ pathname: '/login', query: next ? { next } : undefined }}
      className="whitespace-nowrap rounded-full border border-dark px-3 py-1.5 text-sm font-medium hover:bg-dark/5"
    >
      {t('signIn')}
    </Link>
  );
}
