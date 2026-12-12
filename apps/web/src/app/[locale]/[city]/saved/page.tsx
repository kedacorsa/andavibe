import type { Locale } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SavedScreen } from '../../../../features/saved/saved-lists';
import { requireCity } from '../../../../lib/city';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale; city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/saved', params: { city } },
    title: t('savedTitle', { city: config.name }),
    index: false,
  });
}

/** The page itself holds nothing personal: the lists are asked by the browser (D-080). */
export default async function SavedRoute({ params }: { params: Params }) {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'saved' });
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pt-6">
      <div className="space-y-2">
        <h1 className="font-heading text-3xl md:text-4xl">{t('title')}</h1>
        <p>{t('intro', { city: config.name })}</p>
      </div>
      <SavedScreen city={city} />
    </div>
  );
}
