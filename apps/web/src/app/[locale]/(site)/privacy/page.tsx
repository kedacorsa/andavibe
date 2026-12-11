import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LegalPage } from '../../../../features/legal/legal-page';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legal.privacy' });
  return pageMetadata({
    locale,
    href: '/privacy',
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default function PrivacyRoute() {
  return <LegalPage page="privacy" />;
}
