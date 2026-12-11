import type { PlaceDetail } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { Icon } from '../../components/icon';
import { FavoriteButton, VisitButton } from '../saved/toggle-button';
import { ShareButton } from './share-button';

const SECONDARY =
  'flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dark px-2 py-2.5 text-sm hover:bg-dark/5';

/** Google Maps directions to the pin; no key and nothing sent from here. */
export function directionsUrl(location: PlaceDetail['location']): string {
  const destination = `${String(location.lat)},${String(location.lng)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/**
 * "Cómo llegar" is the one call to action, dark text on orange (D-068). Save and "Ya fui"
 * need an account: their state is asked in the browser, so the page stays cached (D-080).
 */
export function PlaceActions({ city, place }: { city: string; place: PlaceDetail }) {
  const t = useTranslations('place');
  return (
    <div className="space-y-2">
      <a
        href={directionsUrl(place.location)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('directionsLabel', { name: place.name })}
        className="flex items-center justify-center gap-2 rounded-xl bg-cta px-4 py-3 font-medium text-dark hover:brightness-95"
      >
        <Icon name="navigation" className="h-4 w-4" />
        {t('directions')}
      </a>
      <div role="group" aria-label={t('actions')} className="flex gap-2">
        <FavoriteButton
          city={city}
          type="place"
          id={place.id}
          name={place.name}
          className={SECONDARY}
        />
        <VisitButton city={city} placeId={place.id} name={place.name} className={SECONDARY} />
        <ShareButton title={place.name} className={SECONDARY} />
      </div>
    </div>
  );
}
