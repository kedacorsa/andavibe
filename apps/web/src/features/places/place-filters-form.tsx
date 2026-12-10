import type { CategoryOutput, ZoneOutput } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { getPathname, Link } from '../../i18n/navigation';
import { hasFilters, type PlaceListFilters } from '../../lib/place-filters';

const FIELD = 'w-full rounded-xl border border-dark/20 bg-white px-3 py-2';

/**
 * A plain GET form: it works without JavaScript, and the filtered list has its own address
 * that can be shared or bookmarked.
 */
export function PlaceFiltersForm({
  city,
  filters,
  categories,
  zones,
}: {
  city: string;
  filters: PlaceListFilters;
  categories: CategoryOutput[];
  zones: ZoneOutput[];
}) {
  const t = useTranslations('places');
  const locale = useLocale();
  const action = getPathname({ href: { pathname: '/[city]/places', params: { city } }, locale });

  return (
    <form
      action={action}
      method="get"
      aria-label={t('filters')}
      className="grid gap-3 rounded-2xl border border-dark/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end"
    >
      <div>
        <label htmlFor="filter-category" className="mb-1 block text-sm font-medium">
          {t('category')}
        </label>
        <select
          id="filter-category"
          name="category"
          defaultValue={filters.category ?? ''}
          className={FIELD}
        >
          <option value="">{t('any')}</option>
          {categories.map((category) => (
            <option key={category.slug} value={category.slug}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-zone" className="mb-1 block text-sm font-medium">
          {t('zone')}
        </label>
        <select id="filter-zone" name="zone" defaultValue={filters.zone ?? ''} className={FIELD}>
          <option value="">{t('any')}</option>
          {zones.map((zone) => (
            <option key={zone.slug} value={zone.slug}>
              {zone.name}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-2 sm:col-span-2 lg:col-span-1 lg:pb-2">
        <legend className="sr-only">{t('filters')}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="free"
            value="1"
            defaultChecked={filters.free}
            className="h-4 w-4 accent-dark"
          />
          {t('free')}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="iconic"
            value="1"
            defaultChecked={filters.iconic}
            className="h-4 w-4 accent-dark"
          />
          {t('iconic')}
        </label>
      </fieldset>
      <button type="submit" className="rounded-xl bg-dark px-5 py-2.5 font-medium text-surface">
        {t('apply')}
      </button>
      {hasFilters(filters) ? (
        <Link
          href={{ pathname: '/[city]/places', params: { city } }}
          className="py-2 text-center text-sm underline underline-offset-4"
        >
          {t('clear')}
        </Link>
      ) : null}
    </form>
  );
}
