import { createHash } from 'node:crypto';
import { MEDIA_FORMATS } from '@andavibe/shared';

/**
 * The only way the API talks to Cloudinary (D-038): it signs direct uploads from the
 * panel, reads what was really uploaded, and deletes what it refuses. No SDK. Which store
 * runs is decided once at startup; tests use the memory one.
 */
export interface MediaStore {
  /** Parameters and signature for one direct upload into `folder`. */
  signUpload: (folder: string, nowSeconds?: number) => SignedUpload;
  /** What Cloudinary holds under this public id, or null if nothing. */
  describe: (publicId: string) => Promise<StoredImage | null>;
  destroy: (publicId: string) => Promise<void>;
}

export interface SignedUpload {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
}

export interface StoredImage {
  resourceType: string;
  format: string;
  bytes: number;
  width: number;
  height: number;
}

const API = 'https://api.cloudinary.com/v1_1';
const TIMEOUT_MS = 5_000;
const ALLOWED_FORMATS = MEDIA_FORMATS.join(',');

/**
 * Cloudinary's signature: the parameters sorted by name as `key=value&...`, followed by the
 * API secret, hashed with SHA-1. File, API key and resource type are never signed.
 */
export function cloudinarySignature(params: Record<string, string | number>, secret: string) {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${String(params[key])}`)
    .join('&');
  return createHash('sha1')
    .update(payload + secret)
    .digest('hex');
}

export function createCloudinaryStore(options: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  fetchFn?: typeof fetch;
}): MediaStore {
  const fetchFn = options.fetchFn ?? fetch;
  const base = `${API}/${encodeURIComponent(options.cloudName)}`;
  const basicAuth = Buffer.from(`${options.apiKey}:${options.apiSecret}`).toString('base64');

  return {
    signUpload: (folder, nowSeconds = Math.floor(Date.now() / 1000)) => {
      const params = { allowed_formats: ALLOWED_FORMATS, folder, timestamp: nowSeconds };
      return {
        uploadUrl: `${base}/image/upload`,
        apiKey: options.apiKey,
        timestamp: nowSeconds,
        folder,
        allowedFormats: ALLOWED_FORMATS,
        signature: cloudinarySignature(params, options.apiSecret),
      };
    },
    describe: async (publicId) => {
      // Public ids have slashes for folders; each segment is encoded on its own.
      const path = publicId.split('/').map(encodeURIComponent).join('/');
      const res = await fetchFn(`${base}/resources/image/upload/${path}`, {
        headers: { authorization: `Basic ${basicAuth}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 404) return null;
      // The status is enough to debug; the body is not logged.
      if (!res.ok) throw new Error(`Cloudinary answered ${String(res.status)}`);
      const body = (await res.json()) as {
        resource_type: string;
        format: string;
        bytes: number;
        width: number;
        height: number;
      };
      return {
        resourceType: body.resource_type,
        format: body.format,
        bytes: body.bytes,
        width: body.width,
        height: body.height,
      };
    },
    destroy: async (publicId) => {
      const timestamp = Math.floor(Date.now() / 1000);
      const params = { public_id: publicId, timestamp };
      const res = await fetchFn(`${base}/image/destroy`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          public_id: publicId,
          timestamp: String(timestamp),
          api_key: options.apiKey,
          signature: cloudinarySignature(params, options.apiSecret),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Cloudinary answered ${String(res.status)}`);
    },
  };
}

/**
 * Tests and local work without a Cloudinary account: images "uploaded" with put() are
 * described from memory, and destroyed ones are listed in `destroyed`.
 */
export class MemoryMediaStore implements MediaStore {
  readonly images = new Map<string, StoredImage>();
  readonly destroyed: string[] = [];

  put(publicId: string, image: StoredImage): void {
    this.images.set(publicId, image);
  }

  signUpload(folder: string, nowSeconds = Math.floor(Date.now() / 1000)): SignedUpload {
    const params = { allowed_formats: ALLOWED_FORMATS, folder, timestamp: nowSeconds };
    return {
      uploadUrl: 'memory://upload',
      apiKey: 'memory',
      timestamp: nowSeconds,
      folder,
      allowedFormats: ALLOWED_FORMATS,
      signature: cloudinarySignature(params, 'memory'),
    };
  }

  describe(publicId: string): Promise<StoredImage | null> {
    return Promise.resolve(this.images.get(publicId) ?? null);
  }

  destroy(publicId: string): Promise<void> {
    this.images.delete(publicId);
    this.destroyed.push(publicId);
    return Promise.resolve();
  }
}
