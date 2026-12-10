import { VERDE_PACIFICO } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { contrastRatio, MIN_TEXT_CONTRAST, TEXT_PAIRS, themeContrastIssues } from './contrast';

describe('contrastRatio', () => {
  it('gives 21 for black on white and 1 for a color on itself', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#00A86B', '#00A86B')).toBe(1);
  });

  it('matches the ratios written in D-068', () => {
    expect(contrastRatio('#0D2B1F', '#00A86B')).toBeCloseTo(4.93, 2);
    expect(contrastRatio('#0D2B1F', '#FF6B35')).toBeCloseTo(5.36, 2);
    expect(contrastRatio('#FFFFFF', '#FF6B35')).toBeCloseTo(2.84, 2);
  });
});

describe('themeContrastIssues', () => {
  it('passes every text pair of Verde Pacífico', () => {
    expect(themeContrastIssues(VERDE_PACIFICO)).toEqual([]);
    for (const [text, surface] of TEXT_PAIRS) {
      const ratio = contrastRatio(VERDE_PACIFICO.colors[text], VERDE_PACIFICO.colors[surface]);
      expect(ratio).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
  });

  it('reports a theme whose dark color is too light for its call to action', () => {
    const washed = {
      ...VERDE_PACIFICO,
      colors: { ...VERDE_PACIFICO.colors, dark: '#5A6B63' },
    };

    const issues = themeContrastIssues(washed);

    expect(issues.map((issue) => `${issue.text}/${issue.surface}`)).toContain('dark/cta');
    expect(issues.every((issue) => issue.ratio < MIN_TEXT_CONTRAST)).toBe(true);
  });
});
