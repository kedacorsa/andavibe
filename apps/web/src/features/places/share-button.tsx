'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Icon } from '../../components/icon';
import { track } from '../interactions/track';

/** The phone's share sheet when there is one; otherwise copies the link. Counts a `share`. */
export function ShareButton({
  city,
  placeId,
  title,
  className,
}: {
  city: string;
  placeId: string;
  title: string;
  className: string;
}) {
  const t = useTranslations('place');
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        shared();
      } catch {
        // Closing the share sheet is not an error worth showing.
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    shared();
  }

  function shared() {
    track(city, { targetType: 'place', targetId: placeId, kind: 'share' });
  }

  return (
    <>
      <button type="button" onClick={() => void share()} className={className}>
        <Icon name="share" className="h-4 w-4" />
        {t('share')}
      </button>
      <span role="status" className="sr-only">
        {copied ? t('copied') : ''}
      </span>
    </>
  );
}
