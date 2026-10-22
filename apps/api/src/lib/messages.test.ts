import { describe, expect, it } from 'vitest';
import { message, MESSAGES } from './messages';

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('API messages', () => {
  it('has the same keys in Spanish and English', () => {
    expect(keysOf(MESSAGES.en).sort()).toEqual(keysOf(MESSAGES.es).sort());
  });

  it('fills the placeholders', () => {
    const filled = message('en', 'passwordReset', {
      name: 'Ana',
      minutes: '60',
      link: 'https://example.com/x',
    });

    expect(filled.text).toContain('Hi Ana,');
    expect(filled.text).toContain('60 minutes');
    expect(filled.text).toContain('https://example.com/x');
    expect(filled.text).not.toMatch(/\{\w+\}/);
  });
});
