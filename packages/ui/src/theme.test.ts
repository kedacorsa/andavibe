import { type TenantTheme, VERDE_PACIFICO } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { CSS_VARIABLES, themeToCss, themeToCssVariables } from './theme';

describe('themeToCssVariables', () => {
  it('maps every theme value to its CSS variable', () => {
    expect(themeToCssVariables(VERDE_PACIFICO)).toEqual({
      [CSS_VARIABLES.colorPrimary]: '#00a86b',
      [CSS_VARIABLES.colorAccent]: '#7ed957',
      [CSS_VARIABLES.colorDark]: '#0d2b1f',
      [CSS_VARIABLES.colorBackground]: '#f0faf4',
      [CSS_VARIABLES.colorCta]: '#ff6b35',
      [CSS_VARIABLES.fontHeading]: "'Montserrat', sans-serif",
      [CSS_VARIABLES.fontHeadingWeight]: '800',
      [CSS_VARIABLES.fontBody]: "'DM Sans', sans-serif",
      [CSS_VARIABLES.fontBodyWeight]: '400',
    });
  });

  it('refuses a theme that would inject CSS', () => {
    const malicious = {
      ...VERDE_PACIFICO,
      colors: { ...VERDE_PACIFICO.colors, primary: 'red; } body { display: none' },
    } as unknown as TenantTheme;

    expect(() => themeToCssVariables(malicious)).toThrow();
  });
});

describe('themeToCss', () => {
  it('renders a rule for the given selector', () => {
    const css = themeToCss(VERDE_PACIFICO, '[data-city="cali"]');

    expect(css.startsWith('[data-city="cali"] {\n')).toBe(true);
    expect(css).toContain('  --av-color-primary: #00a86b;\n');
  });
});
