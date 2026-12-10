import type { PlaceSummary, RouteSummary } from '@andavibe/shared';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '../i18n/navigation';
import { distance, duration } from '../lib/format';
import { Photo } from './photo';

const CARD = 'group block overflow-hidden rounded-2xl border border-dark/10 bg-white';
const CARD_SIZES = '(min-width: 1024px) 280px, (min-width: 768px) 33vw, 70vw';

/** A place with its cover, name and a short line: zone, free, or distance. */
export function PlaceCard({
  city,
  place,
  zoneName,
  priority = false,
  compact = false,
  withSummary = false,
}: {
  city: string;
  place: PlaceSummary;
  zoneName?: string | null;
  priority?: boolean;
  /** Small card for "Nearby": shorter photo, one line. */
  compact?: boolean;
  /** The places list adds the summary under the name. */
  withSummary?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const details = [
    place.distanceMeters === undefined
      ? zoneName
      : t('card.away', {
          distance: (() => {
            const d = distance(place.distanceMeters, locale);
            return t(`time.${d.key}`, d.values);
          })(),
        }),
    place.isFree ? t('card.free') : null,
  ].filter(Boolean);

  return (
    <Link
      href={{ pathname: '/[city]/places/[slug]', params: { city, slug: place.slug } }}
      className={CARD}
    >
      <Photo
        media={place.cover}
        fallbackAlt={place.name}
        sizes={compact ? '160px' : CARD_SIZES}
        maxWidth={compact ? 480 : 640}
        priority={priority}
        className={`w-full transition-transform group-hover:scale-[1.02] ${compact ? 'aspect-[4/3]' : 'aspect-[4/3] md:aspect-[3/2]'}`}
      />
      <div className={compact ? 'p-2' : 'p-3'}>
        <h3 className={`font-medium ${compact ? 'text-sm' : ''}`}>{place.name}</h3>
        {withSummary && place.summary ? (
          <p className="mt-0.5 line-clamp-2 text-sm">{place.summary}</p>
        ) : null}
        {details.length > 0 ? <p className="text-sm text-dark/80">{details.join(' · ')}</p> : null}
      </div>
    </Link>
  );
}

/** A route: cover, name, stops, mode and duration. */
export function RouteCard({ city, route }: { city: string; route: RouteSummary }) {
  const t = useTranslations();
  const time = route.durationMinutes ? duration(route.durationMinutes) : null;
  const details = [
    t('card.stops', { count: route.stopCount }),
    t(`card.modes.${route.mode}`),
    time ? t(`time.${time.key}`, time.values) : null,
  ].filter(Boolean);
  return (
    <Link
      href={{ pathname: '/[city]/routes/[slug]', params: { city, slug: route.slug } }}
      className={CARD}
    >
      <Photo
        media={route.cover}
        fallbackAlt={route.name}
        sizes={CARD_SIZES}
        maxWidth={640}
        className="aspect-[4/3] w-full transition-transform group-hover:scale-[1.02] md:aspect-[3/2]"
      />
      <div className="p-3">
        <h3 className="font-medium">{route.name}</h3>
        <p className="text-sm text-dark/80">{details.join(' · ')}</p>
      </div>
    </Link>
  );
}

/** A getaway: cover, name and the time from the city. */
export function GetawayCard({
  city,
  cityName,
  getaway,
}: {
  city: string;
  cityName: string;
  getaway: PlaceSummary;
}) {
  const t = useTranslations();
  const time = getaway.travelMinutes ? duration(getaway.travelMinutes) : null;
  return (
    <Link
      href={{ pathname: '/[city]/getaways/[slug]', params: { city, slug: getaway.slug } }}
      className={CARD}
    >
      <Photo
        media={getaway.cover}
        fallbackAlt={getaway.name}
        sizes={CARD_SIZES}
        maxWidth={640}
        className="aspect-[4/3] w-full transition-transform group-hover:scale-[1.02] md:aspect-[3/2]"
      />
      <div className="p-3">
        <h3 className="font-medium">{getaway.name}</h3>
        {time ? (
          <p className="text-sm text-dark/80">
            {t('card.fromCity', { time: t(`time.${time.key}`, time.values), city: cityName })}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
