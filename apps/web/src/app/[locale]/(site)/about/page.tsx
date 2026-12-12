import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LegalPage } from '../../../../features/legal/legal-page';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'legal.about' });
  return pageMetadata({
    locale,
    href: '/about',
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

export default function AboutRoute() {
  return <LegalPage page="about" />;
}
