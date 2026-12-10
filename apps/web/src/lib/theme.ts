import type { TenantTheme } from '@andavibe/shared';
import { CSS_VARIABLES, themeToCssVariables } from '@andavibe/ui';
import { fontStack } from './fonts';

/**
 * The `:root` rule of a city theme. Colors come straight from tenants.theme (validated again
 * by packages/ui); fonts point to the families the site serves itself.
 */
export function cityThemeCss(theme: TenantTheme): string {
  const variables = {
    ...themeToCssVariables(theme),
    [CSS_VARIABLES.fontHeading]: fontStack(theme.fonts.heading.family),
    [CSS_VARIABLES.fontBody]: fontStack(theme.fonts.body.family),
  };
  const body = Object.entries(variables)
    .map(([name, value]) => `${name}:${value};`)
    .join('');
  return `:root{${body}}`;
}
