import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('uses Argon2id with the OWASP parameters', async () => {
    const hashed = await hashPassword('correct horse battery');

    expect(hashed).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hashed).not.toContain('correct horse battery');
  });

  it('verifies the right password and rejects a wrong one', async () => {
    const hashed = await hashPassword('correct horse battery');

    expect(await verifyPassword(hashed, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(hashed, 'wrong horse battery')).toBe(false);
  });

  it('rejects any password when there is no stored hash', async () => {
    expect(await verifyPassword(null, 'placeholder-password-for-timing')).toBe(false);
  });
});
