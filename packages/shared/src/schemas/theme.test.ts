import { describe, expect, it } from 'vitest';
import { VERDE_PACIFICO } from '../constants/theme';
import { tenantThemeSchema } from './theme';

describe('tenantThemeSchema', () => {
  it('accepts Verde Pacífico', () => {
    expect(tenantThemeSchema.parse(VERDE_PACIFICO)).toEqual(VERDE_PACIFICO);
  });

  it('rejects a color that is not a six digit hex value', () => {
    const theme = { ...VERDE_PACIFICO, colors: { ...VERDE_PACIFICO.colors, primary: 'red' } };

    expect(tenantThemeSchema.safeParse(theme).success).toBe(false);
  });

  it('rejects a font family that could break out of CSS', () => {
    const fonts = {
      ...VERDE_PACIFICO.fonts,
      body: { family: 'x; } body { display: none', weight: 400 },
    };

    expect(tenantThemeSchema.safeParse({ ...VERDE_PACIFICO, fonts }).success).toBe(false);
  });

  it('rejects unknown keys', () => {
    expect(tenantThemeSchema.safeParse({ ...VERDE_PACIFICO, logo: 'x' }).success).toBe(false);
  });

  it('rejects a missing color', () => {
    const { primary, accent, dark, background } = VERDE_PACIFICO.colors;
    const colors = { primary, accent, dark, background };

    expect(tenantThemeSchema.safeParse({ ...VERDE_PACIFICO, colors }).success).toBe(false);
  });
});
