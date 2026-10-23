import { describe, expect, it } from 'vitest';
import { cloudinarySignature, createCloudinaryStore } from './cloudinary';

describe('cloudinarySignature', () => {
  it('matches the example in the Cloudinary documentation', () => {
    // "Generating authentication signatures": these parameters and secret give this hash.
    expect(
      cloudinarySignature(
        {
          eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
          public_id: 'sample_image',
          timestamp: 1315060510,
        },
        'abcd',
      ),
    ).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e');
  });

  it('sorts the parameters, so their order does not matter', () => {
    expect(cloudinarySignature({ b: 2, a: 1 }, 's')).toBe(cloudinarySignature({ a: 1, b: 2 }, 's'));
  });
});

describe('createCloudinaryStore', () => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const store = createCloudinaryStore({
    cloudName: 'demo',
    apiKey: 'key',
    apiSecret: 'secret',
    fetchFn: (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      calls.push({ url, init });
      if (url.includes('/resources/image/upload/andavibe/cali/missing')) {
        return Promise.resolve(new Response('{}', { status: 404 }));
      }
      return Promise.resolve(
        Response.json({
          resource_type: 'image',
          format: 'png',
          bytes: 1234,
          width: 10,
          height: 20,
        }),
      );
    },
  });

  it('signs an upload into the folder, only for jpg, png and webp', () => {
    const signed = store.signUpload('andavibe/cali', 1_800_000_000);

    expect(signed).toEqual({
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      apiKey: 'key',
      timestamp: 1_800_000_000,
      folder: 'andavibe/cali',
      allowedFormats: 'jpg,png,webp',
      signature: cloudinarySignature(
        { allowed_formats: 'jpg,png,webp', folder: 'andavibe/cali', timestamp: 1_800_000_000 },
        'secret',
      ),
    });
  });

  it('reads what was really uploaded, and null when nothing is there', async () => {
    expect(await store.describe('andavibe/cali/photo one')).toEqual({
      resourceType: 'image',
      format: 'png',
      bytes: 1234,
      width: 10,
      height: 20,
    });
    expect(calls.at(-1)?.url).toBe(
      'https://api.cloudinary.com/v1_1/demo/resources/image/upload/andavibe/cali/photo%20one',
    );
    expect(new Headers(calls.at(-1)?.init?.headers).get('authorization')).toBe(
      `Basic ${Buffer.from('key:secret').toString('base64')}`,
    );
    expect(await store.describe('andavibe/cali/missing')).toBeNull();
  });

  it('destroys with a signed request', async () => {
    await store.destroy('andavibe/cali/refused');
    const body = calls.at(-1)?.init?.body as URLSearchParams;

    expect(calls.at(-1)?.url).toBe('https://api.cloudinary.com/v1_1/demo/image/destroy');
    expect(body.get('public_id')).toBe('andavibe/cali/refused');
    expect(body.get('signature')).toBe(
      cloudinarySignature(
        { public_id: 'andavibe/cali/refused', timestamp: Number(body.get('timestamp')) },
        'secret',
      ),
    );
    expect(body.get('api_key')).toBe('key');
  });
});
