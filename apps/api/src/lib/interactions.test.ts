import { describe, expect, it } from 'vitest';
import { dayBefore, dayIn, interactionsKey } from './interactions';

describe('interaction days (D-082)', () => {
  it('counts in the city calendar, not in UTC', () => {
    // 02:00 UTC on the 2nd is still 21:00 on the 1st in Cali.
    const at = new Date('2026-03-02T02:00:00Z');
    expect(dayIn('America/Bogota', at)).toBe('2026-03-01');
    expect(dayIn('Europe/Madrid', at)).toBe('2026-03-02');
  });

  it('steps back across months and years', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
  });

  it('keys by city and day only', () => {
    expect(interactionsKey('t-1', '2026-03-01')).toBe('interactions:t-1:2026-03-01');
  });
});
