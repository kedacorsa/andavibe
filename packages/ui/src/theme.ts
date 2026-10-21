import { type TenantTheme, tenantThemeSchema } from '@andavibe/shared';

/** CSS custom properties every app reads. Components use these names, never raw colors. */
export const CSS_VARIABLES = {
  colorPrimary: '--av-color-primary',
  colorAccent: '--av-color-accent',
  colorDark: '--av-color-dark',
  colorBackground: '--av-color-background',
  colorCta: '--av-color-cta',
  fontHeading: '--av-font-heading',
  fontHeadingWeight: '--av-font-heading-weight',
  fontBody: '--av-font-body',
  fontBodyWeight: '--av-font-body-weight',
} as const;

/**
 * Turns a city theme into CSS custom properties. The theme comes from the database,
 * so it is validated again here before any value reaches CSS. Hex colors are lowercased,
 * the same form Prettier gives tokens.css.
 */
export function themeToCssVariables(theme: TenantTheme): Record<string, string> {
  const { colors, fonts } = tenantThemeSchema.parse(theme);
  return {
    [CSS_VARIABLES.colorPrimary]: colors.primary.toLowerCase(),
    [CSS_VARIABLES.colorAccent]: colors.accent.toLowerCase(),
    [CSS_VARIABLES.colorDark]: colors.dark.toLowerCase(),
    [CSS_VARIABLES.colorBackground]: colors.background.toLowerCase(),
    [CSS_VARIABLES.colorCta]: colors.cta.toLowerCase(),
    [CSS_VARIABLES.fontHeading]: `'${fonts.heading.family}', sans-serif`,
    [CSS_VARIABLES.fontHeadingWeight]: String(fonts.heading.weight),
    [CSS_VARIABLES.fontBody]: `'${fonts.body.family}', sans-serif`,
    [CSS_VARIABLES.fontBodyWeight]: String(fonts.body.weight),
  };
}

/** Renders a theme as a CSS rule, for example `:root { --av-color-primary: #00A86B; }`. */
export function themeToCss(theme: TenantTheme, selector = ':root'): string {
  const declarations = Object.entries(themeToCssVariables(theme))
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');
  return `${selector} {\n${declarations}\n}\n`;
}
