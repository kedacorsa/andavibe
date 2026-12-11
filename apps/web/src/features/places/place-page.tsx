import type { PlaceDetail, PlaceSummary } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { PlaceCard } from '../../components/cards';
import { Section } from '../../components/section';
import { Link } from '../../i18n/navigation';
import { TrackView } from '../interactions/track-view';
import { LazyPlaceMap } from '../map/lazy-place-map';
import { PlaceActions } from './place-actions';
import { FactList, FactTiles } from './place-facts';
import { PlaceGallery } from './place-gallery';

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="font-heading text-lg">{title}</h2>
      <p className="mt-1 leading-relaxed whitespace-pre-line">{children}</p>
    </section>
  );
}

/**
 * The public card of a place, in the order of docs/04-pantallas.md. Phones: one column with
 * the actions under the title. Desktop: texts on the left, a side card with the facts, the
 * map and the actions.
 */
export function PlacePage({
  city,
  place,
  categoryName,
  zoneName,
  nearby,
  nearbyZones,
}: {
  city: string;
  place: PlaceDetail;
  categoryName: string | null;
  zoneName: string | null;
  nearby: PlaceSummary[];
  nearbyZones: Record<string, string>;
}) {
  const t = useTranslations('place');
  const mapLabel = t('mapLabel', { name: place.name });
  const map = <LazyPlaceMap point={place.location} label={mapLabel} buttonText={t('showMap')} />;

  return (
    <article className="mx-auto max-w-6xl md:px-4 md:pt-6">
      <TrackView city={city} targetType="place" targetId={place.id} />
      <PlaceGallery name={place.name} media={place.media} />

      {/*
        On desktop the side panel sits beside the text, but in the page order it comes before the
        routes and nearby places, so the keyboard reaches directions, save, been there and share
        first. The grid places each part in its column.
      */}
      <div className="px-4 md:px-0 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-10">
        <div className="lg:col-start-1 lg:row-start-1">
          <ul className="mt-4 flex flex-wrap gap-1.5 text-xs">
            {place.isIconic ? (
              <li className="rounded-full bg-accent px-2.5 py-1 font-medium">{t('iconic')}</li>
            ) : null}
            {[categoryName, zoneName].filter(Boolean).map((label) => (
              <li key={label} className="rounded-full border border-dark/20 bg-white px-2.5 py-1">
                {label}
              </li>
            ))}
          </ul>
          <h1 className="mt-2 font-heading text-3xl md:text-4xl">{place.name}</h1>
          {place.summary ? <p className="mt-2 text-lg">{place.summary}</p> : null}
          {place.fallback ? (
            <p className="mt-3 rounded-xl bg-white p-3 text-sm">{t('fallback')}</p>
          ) : null}

          <div className="mt-4 space-y-4 lg:hidden">
            <FactTiles place={place} />
            <PlaceActions city={city} place={place} />
          </div>

          {place.whyGo ? <Block title={t('whyGo')}>{place.whyGo}</Block> : null}
          {place.howToGet ? <Block title={t('howToGet')}>{place.howToGet}</Block> : null}
          {place.whatToDo ? <Block title={t('whatToDo')}>{place.whatToDo}</Block> : null}
          {place.safetyTip ? (
            <aside className="mt-6 border-l-4 border-primary bg-accent/25 p-3">
              <p>
                <strong className="font-medium">{t('tip')}</strong> {place.safetyTip}
              </p>
            </aside>
          ) : null}

          <div className="mt-6 lg:hidden">
            <FactList place={place} className="mb-4 rounded-xl bg-white p-4" />
            {map}
          </div>
        </div>

        <aside className="hidden lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block">
          <div className="sticky top-20 mt-6 space-y-4 rounded-2xl border border-dark/10 bg-white p-5">
            <FactList place={place} />
            {map}
            <PlaceActions city={city} place={place} />
          </div>
        </aside>

        <div className="lg:col-start-1 lg:row-start-2">
          {place.routes.length > 0 ? (
            <section className="mt-8">
              <h2 className="font-heading text-lg">{t('routesWith')}</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {place.routes.map((route) => (
                  <li key={route.slug}>
                    <Link
                      href={{
                        pathname: '/[city]/routes/[slug]',
                        params: { city, slug: route.slug },
                      }}
                      className="block rounded-full border border-dark/20 bg-white px-3 py-1.5 text-sm hover:bg-dark/5"
                    >
                      {route.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {nearby.length > 0 ? (
            <Section id="nearby" title={t('nearby')}>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {nearby.map((item) => (
                  <li key={item.slug}>
                    <PlaceCard
                      city={city}
                      place={item}
                      zoneName={item.zone ? nearbyZones[item.zone] : null}
                      compact
                    />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </div>
      </div>
    </article>
  );
}
