import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderDefaultTokens } from './tokens';

describe('tokens.css', () => {
  it('matches VERDE_PACIFICO; run `pnpm --filter @andavibe/ui tokens` if it drifted', () => {
    const file = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

    expect(file).toBe(renderDefaultTokens());
  });
});
