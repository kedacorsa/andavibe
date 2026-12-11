import type { PlaceSummary } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { GetawayCard } from '../../components/cards';
import { Icon } from '../../components/icon';
import { EmptyNote } from '../../components/section';
import { Link } from '../../i18n/navigation';

/** The getaways of a city: cards with the time from the city, and the next page. */
export function GetawaysList({
  city,
  cityName,
  getaways,
  nextCursor,
}: {
  city: string;
  cityName: string;
  getaways: PlaceSummary[];
  nextCursor: string | null;
}) {
  const t = useTranslations('getaways');
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <h1 className="font-heading text-3xl md:text-4xl">{t('title', { city: cityName })}</h1>
      <p className="mt-1">{t('lead', { city: cityName })}</p>
      <section aria-labelledby="getaways-results" className="mt-6">
        <h2 id="getaways-results" className="sr-only">
          {t('listLabel')}
        </h2>
        {getaways.length === 0 ? (
          <EmptyNote>{t('empty', { city: cityName })}</EmptyNote>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {getaways.map((getaway) => (
              <li key={getaway.slug}>
                <GetawayCard city={city} cityName={cityName} getaway={getaway} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {nextCursor ? (
        <div className="mt-6 text-center">
          <Link
            href={{ pathname: '/[city]/getaways', params: { city }, query: { cursor: nextCursor } }}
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
