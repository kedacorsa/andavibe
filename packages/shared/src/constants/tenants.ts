/**
 * First path segments that are not cities: fixed routes of /v1 (docs/03-api.md) and of the
 * admin, where the city is also the first segment (D-044). A city can never take one of
 * these slugs, or its routes would collide with them.
 */
export const RESERVED_CITY_SLUGS = [
  // API: /v1/{segment}
  'tenants',
  'auth',
  'me',
  'admin',
  // Admin: /{segment}. A test in apps/admin fails if a fixed route is missing here.
  'ingresar',
  'plataforma',
  // Web: /{locale}/{segment}, pages without a city in both languages. A test in apps/web fails
  // if a fixed route is missing here (D-078).
  'login',
  'signup',
  'registro',
  'reset',
  'recuperar',
  'verify',
  'verificar',
  'account',
  'cuenta',
  'about',
  'acerca',
  'privacy',
  'privacidad',
  'terms',
  'terminos',
] as const;
