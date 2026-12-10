import { useTranslations } from 'next-intl';

/** Shown while a city page is generated: blocks in the shape of the cards. */
export default function Loading() {
  const t = useTranslations('state');
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-6xl px-4 py-8">
      <span className="sr-only">{t('loading')}</span>
      <div aria-hidden="true" className="animate-pulse space-y-4">
        <div className="h-40 rounded-2xl bg-dark/10" />
        <div className="h-6 w-48 rounded bg-dark/10" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="aspect-[4/3] rounded-2xl bg-dark/10" />
          ))}
        </div>
      </div>
    </div>
  );
}
