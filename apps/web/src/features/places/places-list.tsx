import type { CategoryOutput, PlaceSummary, ZoneOutput } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { PlaceCard } from '../../components/cards';
import { Icon } from '../../components/icon';
import { EmptyNote } from '../../components/section';
import { Link } from '../../i18n/navigation';
import { filtersQuery, hasFilters, type PlaceListFilters } from '../../lib/place-filters';
import { PlaceFiltersForm } from './place-filters-form';

/** The places of a city: filters, cards with photo, name and summary, and the next page. */
export function PlacesList({
  city,
  cityName,
  filters,
  places,
  nextCursor,
  categories,
  zones,
}: {
  city: string;
  cityName: string;
  filters: PlaceListFilters;
  places: PlaceSummary[];
  nextCursor: string | null;
  categories: CategoryOutput[];
  zones: ZoneOutput[];
}) {
  const t = useTranslations('places');
  const zoneNames = Object.fromEntries(zones.map((zone) => [zone.slug, zone.name]));
  const filtered = hasFilters(filters);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl md:text-4xl">{t('title', { city: cityName })}</h1>
          <p className="mt-1">{t('lead', { city: cityName })}</p>
        </div>
        <Link
          href={{ pathname: '/[city]/map', params: { city } }}
          className="flex items-center gap-1.5 rounded-xl border border-dark px-3 py-2 text-sm hover:bg-dark/5"
        >
          <Icon name="map" className="h-4 w-4" />
          {t('mapView')}
        </Link>
      </div>

      <div className="mt-5">
        <PlaceFiltersForm city={city} filters={filters} categories={categories} zones={zones} />
      </div>

      <section aria-labelledby="places-results" className="mt-6">
        <h2 id="places-results" className="sr-only">
          {t('listLabel')}
        </h2>
        {places.length === 0 ? (
          filtered ? (
            <EmptyNote>
              {t('noResults')}{' '}
              <Link
                href={{ pathname: '/[city]/places', params: { city } }}
                className="font-medium underline underline-offset-4"
              >
                {t('clear')}
              </Link>
            </EmptyNote>
          ) : (
            <EmptyNote>{t('empty', { city: cityName })}</EmptyNote>
          )
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {places.map((place, index) => (
              <li key={place.slug}>
                <PlaceCard
                  city={city}
                  place={place}
                  zoneName={place.zone ? zoneNames[place.zone] : null}
                  priority={index === 0 && !filters.cursor}
                  withSummary
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {nextCursor ? (
        <div className="mt-6 text-center">
          <Link
            href={{
              pathname: '/[city]/places',
              params: { city },
              query: filtersQuery({ ...filters, cursor: nextCursor }),
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-dark px-5 py-3 font-medium text-surface"
          >
            {t('more')}
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
