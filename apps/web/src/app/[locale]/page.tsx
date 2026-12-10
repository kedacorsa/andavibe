import { hasLocale } from 'next-intl';
import { notFound } from 'next/navigation';
import { redirect } from '../../i18n/navigation';
import { routing } from '../../i18n/routing';
import { DEFAULT_CITY } from '../../lib/config';

/** `/{locale}` goes to the pilot city; with more cities this becomes a picker. */
export default async function LocaleRoot({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  redirect({ href: { pathname: '/[city]', params: { city: DEFAULT_CITY } }, locale });
}
