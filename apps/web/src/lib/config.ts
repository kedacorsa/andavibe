// Settings of the public site. Only NEXT_PUBLIC_ values reach the browser (control 1).

/** The pilot city: the root sends visitors here until there is a city picker. */
export const DEFAULT_CITY = 'cali';

/** Where the server reads the API from. Server only. */
export function apiUrl(): string {
  const value = process.env.API_URL;
  if (!value) throw new Error('Falta la variable de entorno API_URL');
  return value;
}

/** Cloudinary cloud of the images; empty in local work without an account (D-070). */
export const CLOUDINARY_CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? '';

/** Public address of the site, for canonical links, hreflang, Open Graph and the sitemap. */
export function siteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) throw new Error('Falta la variable de entorno NEXT_PUBLIC_SITE_URL');
  return new URL(value).origin;
}

/**
 * Where the browser calls the API: the search, so its limit counts per visitor, and everything
 * personal (session, account, favorites), which never goes through the web server (D-078).
 */
export const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

/** Turnstile widget of sign-up and recovery (D-081). Its secret half lives only in the API. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

/** Cloudflare Web Analytics site token, public by design; empty loads no script (D-084). */
export const CF_ANALYTICS_TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN ?? '';

/** Where visitors write about their data and the site (privacy policy, terms). */
export const CONTACT_EMAIL = 'contacto@andavibe.com';
