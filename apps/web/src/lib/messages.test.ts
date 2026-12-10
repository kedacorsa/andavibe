import { describe, expect, it } from 'vitest';
import { messages } from '../i18n/messages';

function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe('messages', () => {
  it('has the same keys in Spanish and English', () => {
    expect(keysOf(messages.en).sort()).toEqual(keysOf(messages.es).sort());
  });

  it('has no empty text', () => {
    for (const locale of [messages.es, messages.en]) {
      expect(JSON.stringify(locale)).not.toMatch(/:\s*""/);
    }
  });
});
