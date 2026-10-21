import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ERROR_STATUS } from './errors';

// Keeps the code list and the contract table in docs/03-api.md in sync.
describe('ERROR_STATUS', () => {
  it('matches the error table in docs/03-api.md', () => {
    const doc = readFileSync(new URL('../../../../docs/03-api.md', import.meta.url), 'utf8');
    const rows = [...doc.matchAll(/^\| (\d{3}) \| `([a-z_]+)` \|/gm)].map(([, status, code]) => [
      code,
      Number(status),
    ]);

    expect(Object.fromEntries(rows)).toEqual(ERROR_STATUS);
  });
});
