import type { RouteDetail } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '../../components/icon';
import { Photo } from '../../components/photo';
import { Link } from '../../i18n/navigation';
import { distance, duration } from '../../lib/format';
import { LazyRouteMap } from '../map/lazy-route-map';
import { TrackView } from '../interactions/track-view';
import { FavoriteButton } from '../saved/toggle-button';

/**
 * A route (docs/04-pantallas.md): cover, description, the map with its line and the numbered
 * stops, each with its note and a link to its page. The numbers on the map are the ones here.
 */
export function RoutePage({ city, route }: { city: string; route: RouteDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const time = route.durationMinutes ? duration(route.durationMinutes) : null;
  const length = route.distanceKm ? distance(route.distanceKm * 1000, locale) : null;
  const facts = [
    { icon: 'route' as const, text: t('card.stops', { count: route.stops.length }) },
    { icon: 'navigation' as const, text: t(`card.modes.${route.mode}`) },
    time ? { icon: 'clock' as const, text: t(`time.${time.key}`, time.values) } : null,
    length ? { icon: 'map' as const, text: t(`time.${length.key}`, length.values) } : null,
  ].filter((fact) => fact !== null);

  return (
    <article className="mx-auto max-w-4xl md:px-4 md:pt-6">
      <TrackView city={city} targetType="route" targetId={route.id} />
      <Photo
        media={route.cover}
        fallbackAlt={route.name}
        sizes="(min-width: 896px) 864px, 100vw"
        maxWidth={1440}
        priority
        className="aspect-[16/9] w-full md:rounded-2xl"
      />
      <div className="px-4 md:px-0">
        <h1 className="mt-4 font-heading text-3xl md:text-4xl">{route.name}</h1>
        {route.summary ? <p className="mt-2 text-lg">{route.summary}</p> : null}
        {route.fallback ? (
          <p className="mt-3 rounded-xl bg-white p-3 text-sm">{t('route.fallback')}</p>
        ) : null}
        <ul aria-label={t('route.facts')} className="mt-4 flex flex-wrap gap-2 text-sm">
          {facts.map((fact) => (
            <li
              key={fact.text}
              className="flex items-center gap-1.5 rounded-full border border-dark/20 bg-white px-3 py-1"
            >
              <Icon name={fact.icon} className="h-4 w-4" />
              {fact.text}
            </li>
          ))}
        </ul>
        {/* Save asks for its state in the browser: content pages never read the session (D-080). */}
        <div className="mt-4 flex">
          <FavoriteButton
            city={city}
            type="route"
            id={route.id}
            name={route.name}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-dark px-4 py-2.5 text-sm hover:bg-dark/5"
          />
        </div>
        {route.description ? (
          <p className="mt-6 leading-relaxed whitespace-pre-line">{route.description}</p>
        ) : null}

        <section aria-labelledby="route-map" className="mt-8">
          <h2 id="route-map" className="font-heading text-xl">
            {t('route.map')}
          </h2>
          <div className="mt-3">
            <LazyRouteMap
              stops={route.stops.map((stop) => stop.place.location)}
              label={t('route.mapLabel', { name: route.name })}
              buttonText={t('route.showMap')}
            />
          </div>
        </section>

        <section aria-labelledby="route-stops" className="mt-8">
          <h2 id="route-stops" className="font-heading text-xl">
            {t('route.stops')}
          </h2>
          <ol className="mt-3 space-y-3">
            {route.stops.map((stop, index) => (
              <li key={stop.place.slug} className="flex gap-3 rounded-xl bg-white p-4">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cta font-semibold text-dark"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-medium">
                    <span className="sr-only">{t('route.stopNumber', { number: index + 1 })} </span>
                    {stop.place.name}
                  </h3>
                  {stop.note ? <p className="mt-1 text-sm">{stop.note}</p> : null}
                  <Link
                    href={{
                      pathname:
                        stop.place.kind === 'getaway'
                          ? '/[city]/getaways/[slug]'
                          : '/[city]/places/[slug]',
                      params: { city, slug: stop.place.slug },
                    }}
                    className="mt-1 inline-flex items-center gap-1 text-sm font-medium underline underline-offset-4"
                  >
                    {t('route.openStop', { name: stop.place.name })}
                    <Icon name="arrowRight" className="h-4 w-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
}
