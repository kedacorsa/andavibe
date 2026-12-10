import { type TenantTheme, VERDE_PACIFICO } from '@andavibe/shared';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./fonts', () => ({
  fontStack: (family: string) =>
    family === 'Montserrat' ? "'__Montserrat_x', sans-serif" : `'${family}', sans-serif`,
}));

const { cityThemeCss } = await import('./theme');

describe('cityThemeCss', () => {
  it('sets every color of tenants.theme and the served font stacks', () => {
    const css = cityThemeCss(VERDE_PACIFICO);

    expect(css.startsWith(':root{')).toBe(true);
    expect(css).toContain('--av-color-primary:#00a86b;');
    expect(css).toContain('--av-color-cta:#ff6b35;');
    expect(css).toContain("--av-font-heading:'__Montserrat_x', sans-serif;");
    expect(css).toContain("--av-font-body:'DM Sans', sans-serif;");
  });

  it('follows another city theme without code changes', () => {
    const other = {
      ...VERDE_PACIFICO,
      colors: { ...VERDE_PACIFICO.colors, primary: '#123456' },
    } satisfies TenantTheme;

    expect(cityThemeCss(other)).toContain('--av-color-primary:#123456;');
  });

  it('refuses a theme that would inject CSS', () => {
    const bad = {
      ...VERDE_PACIFICO,
      colors: { ...VERDE_PACIFICO.colors, dark: '#000;}body{display:none' },
    } as unknown as TenantTheme;

    expect(() => cityThemeCss(bad)).toThrow();
  });
});
