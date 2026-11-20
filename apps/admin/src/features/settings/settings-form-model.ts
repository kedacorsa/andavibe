import { type CitySettings, type Locale, LOCALES, tenantThemeSchema } from '@andavibe/shared';

// The city settings form as plain data (D-050). Numbers are strings while typed.

export const COLOR_KEYS = ['primary', 'accent', 'dark', 'background', 'cta'] as const;
export const FONT_KEYS = ['heading', 'body'] as const;

export interface SettingsDraft {
  lat: string;
  lng: string;
  zoom: string;
  locales: Locale[];
  defaultLocale: Locale;
  theme: CitySettings['theme'];
}

export function settingsDraftOf(settings: CitySettings): SettingsDraft {
  return {
    lat: String(settings.center.lat),
    lng: String(settings.center.lng),
    zoom: String(settings.defaultZoom),
    locales: LOCALES.filter((locale) => settings.locales.includes(locale)),
    defaultLocale: settings.defaultLocale,
    theme: settings.theme,
  };
}

/**
 * The body for PATCH /settings, or null while something on screen is not valid: a center
 * off the map, a zoom outside 1 to 20, no language, or a default language not offered.
 */
export function settingsInputOf(draft: SettingsDraft): Record<string, unknown> | null {
  const lat = Number(draft.lat);
  const lng = Number(draft.lng);
  const zoom = Number(draft.zoom);
  const valid =
    draft.lat.trim() !== '' &&
    draft.lng.trim() !== '' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    Number.isInteger(zoom) &&
    zoom >= 1 &&
    zoom <= 20 &&
    draft.locales.length > 0 &&
    draft.locales.includes(draft.defaultLocale) &&
    tenantThemeSchema.safeParse(draft.theme).success;
  if (!valid) return null;
  return {
    center: { lat, lng },
    defaultZoom: zoom,
    locales: draft.locales,
    defaultLocale: draft.defaultLocale,
    theme: draft.theme,
  };
}

/** Turns a language on or off, keeping the order of LOCALES. */
export function toggleLocale(locales: Locale[], locale: Locale): Locale[] {
  const next = locales.includes(locale)
    ? locales.filter((item) => item !== locale)
    : [...locales, locale];
  return LOCALES.filter((item) => next.includes(item));
}
