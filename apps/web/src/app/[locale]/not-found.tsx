import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { DEFAULT_CITY } from '../../lib/config';

/** Unknown city, place or path, in the language of the path. */
export default function NotFound() {
  const t = useTranslations('state');
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="font-heading text-3xl">{t('notFoundTitle')}</h1>
      <p className="mt-3">{t('notFoundText')}</p>
      <Link
        href={{ pathname: '/[city]', params: { city: DEFAULT_CITY } }}
        className="mt-6 inline-block rounded-xl bg-dark px-5 py-3 font-medium text-surface"
      >
        {t('backHome')}
      </Link>
    </main>
  );
}
