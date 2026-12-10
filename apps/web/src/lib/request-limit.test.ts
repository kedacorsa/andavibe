import { describe, expect, it } from 'vitest';
import { clientIp, createWindowLimiter } from './request-limit';

describe('createWindowLimiter (D-077)', () => {
  it('allows the points of a window, then says how long to wait', () => {
    const limiter = createWindowLimiter(2, 60_000);

    expect(limiter.consume('a', 0)).toBeNull();
    expect(limiter.consume('a', 1_000)).toBeNull();
    expect(limiter.consume('a', 2_000)).toBe(58);
    expect(limiter.consume('b', 2_000)).toBeNull();
  });

  it('starts again when the window ends', () => {
    const limiter = createWindowLimiter(1, 60_000);
    limiter.consume('a', 0);

    expect(limiter.consume('a', 59_000)).toBe(1);
    expect(limiter.consume('a', 60_000)).toBeNull();
  });

  it('sweeps expired keys so many different IPs do not pile up', () => {
    const limiter = createWindowLimiter(1, 1_000);
    for (let i = 0; i < 1_000; i += 1) limiter.consume(`ip-${String(i)}`, 0);

    expect(limiter.consume('ip-0', 5_000)).toBeNull();
    expect(limiter.consume('ip-0', 5_001)).toBe(1);
  });
});

describe('clientIp', () => {
  it('takes the first forwarded address, or unknown', () => {
    const forwarded = new Request('http://web.test', {
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });

    expect(clientIp(forwarded)).toBe('203.0.113.7');
    expect(clientIp(new Request('http://web.test'))).toBe('unknown');
  });
});
