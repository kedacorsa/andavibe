import { type TenantTheme, tenantThemeSchema } from '@andavibe/shared';

// Contrast rule of the theme (D-068). Text sits on the background in dark, and on the
// primary and call-to-action colors in dark too. Primary and accent are never text colors on
// the light background, so they are not pairs here.

/** WCAG AA for body text. */
export const MIN_TEXT_CONTRAST = 4.5;

type ColorName = keyof TenantTheme['colors'];

/** Every allowed text-on-surface pair: [text, surface]. */
export const TEXT_PAIRS: readonly (readonly [ColorName, ColorName])[] = [
  ['dark', 'background'],
  ['background', 'dark'],
  ['dark', 'primary'],
  ['dark', 'accent'],
  ['dark', 'cta'],
];

function channel(hex: string, start: number): number {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two #RRGGBB colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export interface ContrastIssue {
  text: ColorName;
  surface: ColorName;
  ratio: number;
}

/** The pairs of a theme that fall below 4.5:1. An empty list means the theme can be used. */
export function themeContrastIssues(theme: TenantTheme): ContrastIssue[] {
  const { colors } = tenantThemeSchema.parse(theme);
  return TEXT_PAIRS.map(([text, surface]) => ({
    text,
    surface,
    ratio: contrastRatio(colors[text], colors[surface]),
  })).filter((pair) => pair.ratio < MIN_TEXT_CONTRAST);
}
