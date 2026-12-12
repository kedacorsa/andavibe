import { getTranslations } from 'next-intl/server';
import { Link } from '../i18n/navigation';

const LEGAL_LINKS = [
  { pathname: '/about', key: 'aboutLink' },
  { pathname: '/privacy', key: 'privacyLink' },
  { pathname: '/terms', key: 'termsLink' },
] as const;

export async function SiteFooter({ cityName }: { cityName: string }) {
  const t = await getTranslations('footer');
  return (
    <footer className="mt-16 border-t border-dark/10 px-4 pt-8 pb-28 text-sm md:pb-10">
      <div className="mx-auto max-w-6xl space-y-2">
        <p className="font-heading text-base">AndaVibe</p>
        <p>{t('about', { city: cityName })}</p>
        <p className="text-dark/80">{t('testImages')}</p>
        <nav aria-label={t('legal')}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
            {LEGAL_LINKS.map((link) => (
              <li key={link.pathname}>
                <Link href={link.pathname} className="underline underline-offset-4">
                  {t(link.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
