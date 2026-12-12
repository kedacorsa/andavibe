'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from '../../components/icon';
import { Link } from '../../i18n/navigation';
import { safeNext } from '../../lib/next-path';
import { useToggle } from './use-toggle';

interface Texts {
  label: string;
  onLabel: string;
  announceOn: string;
  announceOff: string;
}

/**
 * A button that saves or marks one target. Without a session it leads to sign in and comes back
 * here (docs/04-pantallas.md); with one it changes at once and says so to screen readers.
 */
function ToggleButton({
  path,
  field,
  icon,
  texts,
  className,
}: {
  path: string;
  field: 'saved' | 'visited';
  icon: IconName;
  texts: Texts;
  className: string;
}) {
  const t = useTranslations('saved');
  const pathname = usePathname();
  const { session, signedIn, state, changed, failed, toggle } = useToggle(path, field);

  if (session === 'ready' && !signedIn) {
    const next = safeNext(pathname);
    return (
      <Link href={{ pathname: '/login', query: next ? { next } : undefined }} className={className}>
        <Icon name={icon} className="h-4 w-4" />
        {texts.label}
      </Link>
    );
  }

  const on = state === 'on';
  return (
    <>
      <button
        type="button"
        aria-pressed={on}
        disabled={state === 'unknown'}
        onClick={() => void toggle()}
        // The pressed look comes from aria-pressed, so it also wins over the hover of className.
        className={`${className} aria-pressed:bg-dark aria-pressed:text-surface aria-pressed:hover:bg-dark disabled:opacity-60`}
      >
        <Icon name={icon} className="h-4 w-4" />
        {on ? texts.onLabel : texts.label}
      </button>
      <span role="status" className="sr-only">
        {failed
          ? t('failed')
          : changed === 'on'
            ? texts.announceOn
            : changed === 'off'
              ? texts.announceOff
              : ''}
      </span>
    </>
  );
}

export function FavoriteButton({
  city,
  type,
  id,
  name,
  className,
}: {
  city: string;
  type: 'place' | 'route';
  id: string;
  name: string;
  className: string;
}) {
  const t = useTranslations('saved');
  return (
    <ToggleButton
      path={`/v1/${city}/me/favorites/${type}/${id}`}
      field="saved"
      icon="heart"
      className={className}
      texts={{
        label: t('save'),
        onLabel: t('savedState'),
        announceOn: t('announceSaved', { name }),
        announceOff: t('announceUnsaved', { name }),
      }}
    />
  );
}

export function VisitButton({
  city,
  placeId,
  name,
  className,
}: {
  city: string;
  placeId: string;
  name: string;
  className: string;
}) {
  const t = useTranslations('saved');
  return (
    <ToggleButton
      path={`/v1/${city}/me/visits/${placeId}`}
      field="visited"
      icon="check"
      className={className}
      texts={{
        label: t('beenThere'),
        onLabel: t('beenThere'),
        announceOn: t('announceVisited', { name }),
        announceOff: t('announceUnvisited', { name }),
      }}
    />
  );
}
