// Only the constants: the package index brings every Zod schema into the browser bundle.
import { LOCALES } from '@andavibe/shared/locales';
import { defineRouting } from 'next-intl/routing';

/**
 * Locale always in the path, segments translated (docs/04-pantallas.md). The keys are the
 * folders under src/app/[locale]; each locale shows its own words. Content slugs are the
 * same in both languages.
 */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: 'es',
  localePrefix: 'always',
  pathnames: {
    '/': '/',
    '/[city]': '/[city]',
    '/[city]/places': { es: '/[city]/lugares', en: '/[city]/places' },
    '/[city]/places/[slug]': { es: '/[city]/lugares/[slug]', en: '/[city]/places/[slug]' },
    '/[city]/routes': { es: '/[city]/rutas', en: '/[city]/routes' },
    '/[city]/routes/[slug]': { es: '/[city]/rutas/[slug]', en: '/[city]/routes/[slug]' },
    '/[city]/getaways': { es: '/[city]/escapadas', en: '/[city]/getaways' },
    '/[city]/getaways/[slug]': { es: '/[city]/escapadas/[slug]', en: '/[city]/getaways/[slug]' },
    '/[city]/map': { es: '/[city]/mapa', en: '/[city]/map' },
    '/[city]/search': { es: '/[city]/buscar', en: '/[city]/search' },
    '/[city]/saved': { es: '/[city]/guardados', en: '/[city]/saved' },
    // Pages without a city. Their segments are reserved city slugs (D-044, D-078).
    '/login': { es: '/ingresar', en: '/login' },
    '/signup': { es: '/registro', en: '/signup' },
    '/reset': { es: '/recuperar', en: '/reset' },
    '/verify': { es: '/verificar', en: '/verify' },
    '/account': { es: '/cuenta', en: '/account' },
    '/about': { es: '/acerca', en: '/about' },
    '/privacy': { es: '/privacidad', en: '/privacy' },
    '/terms': { es: '/terminos', en: '/terms' },
  },
});

export type AppPathname = keyof typeof routing.pathnames;
