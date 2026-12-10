import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import * as rootParams from 'next/root-params';
import { messages } from './messages';
import { routing } from './routing';

// Next writes the types of next/root-params into .next when it runs; this is their shape for
// the [locale] root segment, so typecheck works before that too.
const localeSegment = (rootParams as { locale: () => Promise<string | undefined> }).locale;

export default getRequestConfig(async ({ locale: requested }) => {
  // An explicit locale, as in getTranslations({ locale }), wins over the path.
  const candidate = requested ?? (await localeSegment());
  const locale = hasLocale(routing.locales, candidate) ? candidate : routing.defaultLocale;
  return { locale, messages: messages[locale], timeZone: 'America/Bogota' };
});
