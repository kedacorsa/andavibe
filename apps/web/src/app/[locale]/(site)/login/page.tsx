import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '../../../../features/account/auth-card';
import { LoginForm } from '../../../../features/account/login-form';
import { safeNext } from '../../../../lib/next-path';
import { firstParam } from '../../../../features/account/search-param';
import type { SearchParams } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata' });
  // Account screens stay out of indexes (docs/04-pantallas.md).
  return pageMetadata({ locale, href: '/login', title: t('loginTitle'), index: false });
}

/** Reading the query makes the page dynamic: it is never cached. */
export default async function LoginRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: 'auth' });
  return (
    <AuthCard title={t('loginTitle')} intro={t('loginIntro')}>
      <LoginForm
        locale={locale}
        next={safeNext(firstParam(query, 'next'))}
        googleFailed={firstParam(query, 'error') === 'google'}
      />
    </AuthCard>
  );
}
