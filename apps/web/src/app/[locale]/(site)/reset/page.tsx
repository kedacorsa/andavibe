import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '../../../../features/account/auth-card';
import { ForgotForm, ResetForm } from '../../../../features/account/reset-forms';
import { firstParam } from '../../../../features/account/search-param';
import type { SearchParams } from '../../../../lib/place-filters';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata' });
  // Account screens stay out of indexes (docs/04-pantallas.md).
  return pageMetadata({ locale, href: '/reset', title: t('resetTitle'), index: false });
}

/** Without a token it asks for the email; with the token of the email, the new password. */
export default async function ResetRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<SearchParams>;
}) {
  const { locale } = await params;
  const token = firstParam(await searchParams, 'token');
  const t = await getTranslations({ locale, namespace: 'auth' });
  return token ? (
    <AuthCard title={t('resetTitle')}>
      <ResetForm token={token} />
    </AuthCard>
  ) : (
    <AuthCard title={t('forgotTitle')} intro={t('forgotIntro')}>
      <ForgotForm locale={locale} />
    </AuthCard>
  );
}
