import type { PlaceSummary, RouteSummary } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { GetawayCard, PlaceCard, RouteCard } from '../../components/cards';
import { Icon } from '../../components/icon';
import { EmptyNote, Section } from '../../components/section';
import { Link } from '../../i18n/navigation';

// Phones scroll each row sideways; from tablets up the same cards sit in a grid of four,
// so icons, routes and getaways weigh the same on the page (D-070).
const ROW =
  'scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0';
const ITEM = 'w-[70%] shrink-0 snap-start sm:w-[45%] md:w-auto';

export function HomeSections({
  city,
  cityName,
  iconic,
  routes,
  getaways,
  zoneNames,
}: {
  city: string;
  cityName: string;
  iconic: PlaceSummary[];
  routes: RouteSummary[];
  getaways: PlaceSummary[];
  zoneNames: Record<string, string>;
}) {
  const t = useTranslations('home');
  const seeAll = (pathname: '/[city]/places' | '/[city]/routes' | '/[city]/getaways') => (
    <Link
      href={{ pathname, params: { city } }}
      className="flex items-center gap-1 text-sm font-medium underline underline-offset-4"
    >
      {t('seeAll')}
      <Icon name="arrowRight" className="h-4 w-4" />
    </Link>
  );

  return (
    <div className="mx-auto max-w-6xl px-4">
      <Section
        id="iconic"
        title={t('iconic')}
        action={iconic.length > 0 ? seeAll('/[city]/places') : null}
      >
        {iconic.length === 0 ? (
          <EmptyNote>{t('emptyIconic')}</EmptyNote>
        ) : (
          <ul className={ROW}>
            {iconic.map((place, index) => (
              <li key={place.slug} className={ITEM}>
                <PlaceCard
                  city={city}
                  place={place}
                  zoneName={place.zone ? zoneNames[place.zone] : null}
                  priority={index === 0}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Placeholder until sprint 6, when this block lists real events (D-070). */}
      <section
        aria-labelledby="agenda"
        className="mt-10 rounded-2xl border-2 border-dashed border-dark/30 p-5"
      >
        <h2 id="agenda" className="font-heading text-xl md:text-2xl">
          {t('agenda')}
        </h2>
        <p className="mt-1">{t('agendaSoon')}</p>
      </section>

      <Section
        id="routes"
        title={t('routes')}
        action={routes.length > 0 ? seeAll('/[city]/routes') : null}
      >
        {routes.length === 0 ? (
          <EmptyNote>{t('emptyRoutes')}</EmptyNote>
        ) : (
          <ul className={ROW}>
            {routes.map((route) => (
              <li key={route.slug} className={ITEM}>
                <RouteCard city={city} route={route} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        id="getaways"
        title={t('getaways')}
        action={getaways.length > 0 ? seeAll('/[city]/getaways') : null}
      >
        {getaways.length === 0 ? (
          <EmptyNote>{t('emptyGetaways')}</EmptyNote>
        ) : (
          <ul className={ROW}>
            {getaways.map((getaway) => (
              <li key={getaway.slug} className={ITEM}>
                <GetawayCard city={city} cityName={cityName} getaway={getaway} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
