import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openSecret, parseSecretKey, sealSecret } from './secret-box';

const KEY = randomBytes(32);
const SECRET = Buffer.from('a two-factor secret');

describe('secret box', () => {
  it('opens what it sealed, and never stores the secret readable', () => {
    const box = sealSecret(SECRET, KEY, 'user-1');

    expect(box.startsWith('v1.')).toBe(true);
    expect(box).not.toContain(SECRET.toString('base64url'));
    expect(openSecret(box, KEY, 'user-1')).toEqual(SECRET);
  });

  it('uses a new IV every time', () => {
    expect(sealSecret(SECRET, KEY, 'user-1')).not.toBe(sealSecret(SECRET, KEY, 'user-1'));
  });

  it('refuses another key, another context or a changed box', () => {
    const box = sealSecret(SECRET, KEY, 'user-1');
    const [version, iv, tag, body = ''] = box.split('.');
    const flipped = `${body.startsWith('A') ? 'B' : 'A'}${body.slice(1)}`;

    expect(() => openSecret(box, randomBytes(32), 'user-1')).toThrow();
    expect(() => openSecret(box, KEY, 'user-2')).toThrow();
    expect(() => openSecret([version, iv, tag, flipped].join('.'), KEY, 'user-1')).toThrow();
    expect(() => openSecret('v2.a.b.c', KEY, 'user-1')).toThrow('Unknown secret format');
  });

  it('accepts only a 32-byte key in base64', () => {
    expect(parseSecretKey(KEY.toString('base64'))).toEqual(KEY);
    expect(() => parseSecretKey(randomBytes(16).toString('base64'))).toThrow();
  });
});
