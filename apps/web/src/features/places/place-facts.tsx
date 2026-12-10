import type { PlaceDetail } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { Icon, type IconName } from '../../components/icon';
import { duration } from '../../lib/format';

interface Fact {
  key: 'cost' | 'visit' | 'travel' | 'bestTime' | 'hours' | 'address';
  icon: IconName;
  value: string;
}

/** The practical data of a place that exists; empty fields are left out. */
export function usePlaceFacts(place: PlaceDetail): Fact[] {
  const t = useTranslations();
  const time = (minutes: number) => {
    const d = duration(minutes);
    return t(`time.${d.key}`, d.values);
  };
  const facts: (Fact | null)[] = [
    place.costText ? { key: 'cost', icon: 'ticket', value: place.costText } : null,
    place.visitMinutes ? { key: 'visit', icon: 'clock', value: time(place.visitMinutes) } : null,
    place.travelMinutes
      ? { key: 'travel', icon: 'navigation', value: time(place.travelMinutes) }
      : null,
    place.bestTime ? { key: 'bestTime', icon: 'sun', value: place.bestTime } : null,
    place.hoursText ? { key: 'hours', icon: 'clock', value: place.hoursText } : null,
    place.address ? { key: 'address', icon: 'pin', value: place.address } : null,
  ];
  return facts.filter((fact): fact is Fact => fact !== null);
}

/** Phones: the first three facts as tiles under the title. */
export function FactTiles({ place }: { place: PlaceDetail }) {
  const t = useTranslations('place');
  const facts = usePlaceFacts(place).filter(
    (fact) => fact.key !== 'hours' && fact.key !== 'address',
  );
  if (facts.length === 0) return null;
  return (
    <dl className="grid grid-cols-3 gap-2 lg:hidden">
      {facts.slice(0, 3).map((fact) => (
        <div key={fact.key} className="rounded-xl bg-white p-2 text-center">
          <dt className="flex flex-col items-center text-xs text-dark/80">
            <Icon name={fact.icon} className="mb-0.5 h-4 w-4" />
            {t(fact.key)}
          </dt>
          <dd className="text-sm font-medium">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Every fact as a list: the side card on desktop, the facts block on phones. */
export function FactList({ place, className = '' }: { place: PlaceDetail; className?: string }) {
  const t = useTranslations('place');
  const facts = usePlaceFacts(place);
  if (facts.length === 0) return null;
  return (
    <dl className={`space-y-3 ${className}`}>
      {facts.map((fact) => (
        <div key={fact.key}>
          <dt className="text-xs text-dark/80">{t(fact.key)}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
