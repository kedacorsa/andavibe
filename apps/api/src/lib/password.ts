import { ARGON2_OPTIONS } from '@andavibe/shared';
import { hash, verify } from '@node-rs/argon2';

/** Argon2id with the OWASP parameters (D-029, control 10). */
export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

// Checked when the account does not exist or has no password, so the answer takes as long
// as a real check and does not reveal which emails are registered.
let dummyHash: Promise<string> | undefined;

export async function verifyPassword(stored: string | null, password: string): Promise<boolean> {
  dummyHash ??= hashPassword('placeholder-password-for-timing');
  const target = stored ?? (await dummyHash);
  const matches = await verify(target, password).catch(() => false);
  return stored !== null && matches;
}
