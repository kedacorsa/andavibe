import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '../../../../features/account/auth-card';
import { VerifyEmail } from '../../../../features/account/verify-email';
import { firstParam } from '../../../../features/account/search-param';
import type { SearchParams } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata' });
  // Account screens stay out of indexes (docs/04-pantallas.md).
  return pageMetadata({ locale, href: '/verify', title: t('verifyTitle'), index: false });
}

export default async function VerifyRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { locale } = await params;
  const token = firstParam(await searchParams, 'token');
  const t = await getTranslations({ locale, namespace: 'auth' });
  return (
    <AuthCard title={t('verifyTitle')}>
      <VerifyEmail token={token} />
    </AuthCard>
  );
}
