'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '../../../components/icon';

/** The API failed or answered something unexpected: say so and offer to try again. */
export default function CityError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('state');
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-20 text-center">
      <Icon name="alert" className="mx-auto h-10 w-10" />
      <h1 className="mt-3 font-heading text-2xl">{t('errorTitle')}</h1>
      <p className="mt-2">{t('errorText')}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-xl bg-dark px-5 py-3 font-medium text-surface"
      >
        {t('retry')}
      </button>
    </div>
  );
}
