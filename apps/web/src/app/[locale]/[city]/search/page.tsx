import { type Locale, SEARCH_QUERY_LENGTH } from '@andavibe/shared';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Icon } from '../../../../components/icon';
import { SearchResults } from '../../../../features/search/search-results';
import { getPathname } from '../../../../i18n/navigation';
import { requireCity } from '../../../../lib/city';
import { pageMetadata } from '../../../../lib/seo';

type Params = Promise<{ locale: Locale; city: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, city } = await params;
  const config = await requireCity(city);
  const t = await getTranslations({ locale, namespace: 'metadata' });
  // Result pages have no content of their own: out of search engines (docs/04-pantallas.md).
  return pageMetadata({
    locale,
    href: { pathname: '/[city]/search', params: { city } },
    title: t('searchTitle', { city: config.name }),
    index: false,
  });
}

function readQuery(value: string | string[] | undefined): string {
  const q = (Array.isArray(value) ? value[0] : value) ?? '';
  return q.trim().slice(0, SEARCH_QUERY_LENGTH.max);
}

export default async function SearchRoute({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { city } = await params;
  const config = await requireCity(city);
  const q = readQuery((await searchParams).q);
  const t = await getTranslations('search');
  const locale = await getLocale();
  const action = getPathname({ href: { pathname: '/[city]/search', params: { city } }, locale });

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="font-heading text-3xl md:text-4xl">{t('title', { city: config.name })}</h1>
      <form role="search" action={action} method="get" className="mt-4 flex gap-2">
        <label htmlFor="search-q" className="sr-only">
          {t('label')}
        </label>
        <input
          id="search-q"
          name="q"
          type="search"
          defaultValue={q}
          minLength={SEARCH_QUERY_LENGTH.min}
          maxLength={SEARCH_QUERY_LENGTH.max}
          placeholder={t('placeholder')}
          className="min-w-0 flex-1 rounded-xl border border-dark/20 bg-white px-3 py-2.5 placeholder:text-dark/70"
        />
        <button
          type="submit"
          className="flex items-center gap-1 rounded-xl bg-dark px-4 font-medium text-surface"
        >
          <Icon name="search" className="h-4 w-4" />
          {t('submit')}
        </button>
      </form>
      <div className="mt-6">
        <SearchResults key={q} city={city} q={q} />
      </div>
    </div>
  );
}
