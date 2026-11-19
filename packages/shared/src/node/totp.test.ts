import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  generateTotp,
  hotp,
  otpauthUri,
  totpStep,
  verifyTotp,
} from './totp';

// The ASCII key of the RFC 4226 and RFC 6238 SHA-1 test vectors.
const RFC_KEY = Buffer.from('12345678901234567890');

describe('base32', () => {
  it('matches the RFC 4648 vectors, without padding', () => {
    const vectors: [string, string][] = [
      ['', ''],
      ['f', 'MY'],
      ['fo', 'MZXQ'],
      ['foo', 'MZXW6'],
      ['foob', 'MZXW6YQ'],
      ['fooba', 'MZXW6YTB'],
      ['foobar', 'MZXW6YTBOI'],
    ];
    for (const [plain, encoded] of vectors) {
      expect(base32Encode(Buffer.from(plain))).toBe(encoded);
      expect(base32Decode(encoded).toString()).toBe(plain);
    }
  });

  it('reads lower case, spaces and padding, and rejects other characters', () => {
    expect(base32Decode('mzxw 6ytb oi==').toString()).toBe('foobar');
    expect(() => base32Decode('MZXW1')).toThrow();
  });
});

describe('hotp', () => {
  it('matches the RFC 4226 vectors', () => {
    const expected = [
      '755224',
      '287082',
      '359152',
      '969429',
      '338314',
      '254676',
      '287922',
      '162583',
      '399871',
      '520489',
    ];
    expected.forEach((code, counter) => {
      expect(hotp(RFC_KEY, counter)).toBe(code);
    });
  });
});

describe('totp', () => {
  it('matches the RFC 6238 SHA-1 vectors', () => {
    const vectors: [number, string][] = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
      [2000000000, '69279037'],
      [20000000000, '65353130'],
    ];
    for (const [seconds, code] of vectors) {
      expect(generateTotp(RFC_KEY, seconds * 1000, 8)).toBe(code);
    }
  });

  it('accepts the previous, current and next step, and nothing further', () => {
    const now = 1_800_000_000_000;
    const step = totpStep(now);
    for (const offset of [-1, 0, 1]) {
      expect(verifyTotp(RFC_KEY, hotp(RFC_KEY, step + offset), { nowMs: now })).toBe(step + offset);
    }
    for (const offset of [-2, 2]) {
      expect(verifyTotp(RFC_KEY, hotp(RFC_KEY, step + offset), { nowMs: now })).toBeNull();
    }
  });

  it('refuses a step at or before the last one accepted', () => {
    const now = 1_800_000_000_000;
    const step = totpStep(now);
    const code = hotp(RFC_KEY, step);

    expect(verifyTotp(RFC_KEY, code, { nowMs: now, lastStep: step })).toBeNull();
    expect(verifyTotp(RFC_KEY, code, { nowMs: now, lastStep: step + 1 })).toBeNull();
    expect(verifyTotp(RFC_KEY, code, { nowMs: now, lastStep: step - 1 })).toBe(step);
  });

  it('refuses anything that is not six digits', () => {
    for (const code of ['', '12345', '1234567', 'abcdef', ' 123456']) {
      expect(verifyTotp(RFC_KEY, code)).toBeNull();
    }
  });
});

describe('otpauthUri', () => {
  it('builds the link authenticator apps read', () => {
    const uri = otpauthUri({ issuer: 'AndaVibe', account: 'ana@andavibe.test', secret: 'MZXW6' });

    expect(uri).toBe(
      'otpauth://totp/AndaVibe:ana%40andavibe.test?secret=MZXW6&issuer=AndaVibe&algorithm=SHA1&digits=6&period=30',
    );
  });
});
