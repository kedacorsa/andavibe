import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// AES-256-GCM for secrets kept in the database, such as the two-factor secret (control 5,
// D-037). Node only: imported as @andavibe/shared/secret-box.

const VERSION = 'v1';
const IV_BYTES = 12;

/** The key comes from the environment as 32 bytes in base64. Anything else stops the process. */
export function parseSecretKey(base64: string): Buffer {
  const key = Buffer.from(base64, 'base64');
  if (key.length !== 32) throw new Error('The encryption key must be 32 bytes in base64');
  return key;
}

/**
 * Encrypts with a fresh IV. `context` (for example the user id) is authenticated but not
 * stored, so a box copied to another row does not open there.
 */
export function sealSecret(plain: Uint8Array, key: Buffer, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url'));
  return [VERSION, ...parts].join('.');
}

/** Opens a box from sealSecret. Throws if it was changed, or if the key or context differ. */
export function openSecret(box: string, key: Buffer, context: string): Buffer {
  const [version, iv, tag, body] = box.split('.');
  if (version !== VERSION || !iv || !tag || body === undefined) {
    throw new Error('Unknown secret format');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]);
}
