import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AccountScreen } from '../../../../features/account/account-panel';
import { AuthCard } from '../../../../features/account/auth-card';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({ locale, href: '/account', title: t('accountTitle'), index: false });
}

/** The page holds nothing personal: the browser asks for the account (docs/04-pantallas.md). */
export default async function AccountRoute({ params }: { params: Params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'account' });
  return (
    <AuthCard title={t('title')}>
      <AccountScreen />
    </AuthCard>
  );
}
