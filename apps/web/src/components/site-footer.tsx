import { getTranslations } from 'next-intl/server';

export async function SiteFooter({ cityName }: { cityName: string }) {
  const t = await getTranslations('footer');
  return (
    <footer className="mt-16 border-t border-dark/10 px-4 pt-8 pb-28 text-sm md:pb-10">
      <div className="mx-auto max-w-6xl space-y-2">
        <p className="font-heading text-base">AndaVibe</p>
        <p>{t('about', { city: cityName })}</p>
        <p className="text-dark/80">{t('testImages')}</p>
      </div>
    </footer>
  );
}
