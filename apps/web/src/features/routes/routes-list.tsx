import type { RouteSummary } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { RouteCard } from '../../components/cards';
import { Icon } from '../../components/icon';
import { EmptyNote } from '../../components/section';
import { Link } from '../../i18n/navigation';

/** The routes of a city: cards with cover, duration, mode and stops, and the next page. */
export function RoutesList({
  city,
  cityName,
  routes,
  nextCursor,
}: {
  city: string;
  cityName: string;
  routes: RouteSummary[];
  nextCursor: string | null;
}) {
  const t = useTranslations('routes');
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6">
      <h1 className="font-heading text-3xl md:text-4xl">{t('title', { city: cityName })}</h1>
      <p className="mt-1">{t('lead', { city: cityName })}</p>
      <section aria-labelledby="routes-results" className="mt-6">
        <h2 id="routes-results" className="sr-only">
          {t('listLabel')}
        </h2>
        {routes.length === 0 ? (
          <EmptyNote>{t('empty', { city: cityName })}</EmptyNote>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {routes.map((route) => (
              <li key={route.slug}>
                <RouteCard city={city} route={route} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {nextCursor ? (
        <div className="mt-6 text-center">
          <Link
            href={{ pathname: '/[city]/routes', params: { city }, query: { cursor: nextCursor } }}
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
