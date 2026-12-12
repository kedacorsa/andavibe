import { DEFAULT_LOCALE, VERDE_PACIFICO } from '@andavibe/shared';
import type { MetadataRoute } from 'next';
import { getTranslations } from 'next-intl/server';

/**
 * Installable site (D-083): no service worker, since the pilot has no offline mode. One
 * manifest for both languages, written in the default one; the start page picks the city.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getTranslations({ locale: DEFAULT_LOCALE, namespace: 'metadata' });
  return {
    name: t('title'),
    short_name: t('title'),
    description: t('description'),
    lang: DEFAULT_LOCALE,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: VERDE_PACIFICO.colors.primary,
    background_color: VERDE_PACIFICO.colors.background,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
