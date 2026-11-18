import { MAX_MEDIA_BYTES } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';
import { ApiError, createApiClient } from '../../lib/api';
import { messages } from '../../lib/messages';
import { fileProblem, uploadErrorText, uploadPhoto } from './media-upload';

const t = messages.placeForm;
const FIELDS = {
  kind: 'photo',
  credit: 'Ana Gómez',
  license: 'cc-by',
  altEs: 'Vista desde Cristo Rey',
  altEn: 'View from Cristo Rey',
} as const;

describe('fileProblem', () => {
  const jpg = { type: 'image/jpeg', size: 1_000 };

  it('accepts JPG, PNG and WebP up to 10 MB with credit and both alternative texts', () => {
    expect(fileProblem(jpg, FIELDS)).toBeNull();
    expect(fileProblem({ type: 'image/webp', size: MAX_MEDIA_BYTES }, FIELDS)).toBeNull();
  });

  it('says why a file cannot go: type, size, credit or alternative text', () => {
    expect(fileProblem(null, FIELDS)).toBe(t.fileType);
    expect(fileProblem({ type: 'application/pdf', size: 10 }, FIELDS)).toBe(t.fileType);
    expect(fileProblem({ ...jpg, size: MAX_MEDIA_BYTES + 1 }, FIELDS)).toBe(t.fileTooLarge);
    expect(fileProblem(jpg, { ...FIELDS, credit: '   ' })).toBe(t.creditRequired);
    expect(fileProblem(jpg, { ...FIELDS, altEs: '' })).toBe(t.altRequired);
    expect(fileProblem(jpg, { ...FIELDS, altEn: '  ' })).toBe(t.altRequired);
  });
});

describe('uploadPhoto', () => {
  /** An API that signs and registers, and a Cloudinary that answers as scripted. */
  function setup(cloudinary: Response | Error, register: Response) {
    const calls: { url: string; body: unknown }[] = [];
    const answers = [
      Response.json({ data: { csrfToken: 't' } }),
      Response.json({
        data: {
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          apiKey: 'key',
          timestamp: 1_800_000_000,
          folder: 'andavibe/cali',
          allowedFormats: 'jpg,png,webp',
          signature: 'abc',
        },
      }),
      register,
    ];
    const api = createApiClient({
      baseUrl: 'http://api.test',
      fetchFn: (input, init) => {
        calls.push({ url: input as string, body: init?.body });
        const next = answers.shift();
        return next ? Promise.resolve(next) : Promise.reject(new Error('no more answers'));
      },
    });
    const cloud: typeof fetch = (input, init) => {
      calls.push({ url: input as string, body: init?.body });
      return cloudinary instanceof Error ? Promise.reject(cloudinary) : Promise.resolve(cloudinary);
    };
    return { api, cloud, calls };
  }

  it('signs, sends the file straight to Cloudinary and registers it with its credit', async () => {
    const item = { id: 'm1', publicId: 'andavibe/cali/abc' };
    const { api, cloud, calls } = setup(
      Response.json({ public_id: 'andavibe/cali/abc' }),
      Response.json({ data: item }, { status: 201 }),
    );

    expect(await uploadPhoto(api, 'cali', new Blob(['x']), FIELDS, cloud)).toEqual(item);
    expect(calls.map((call) => call.url)).toEqual([
      'http://api.test/v1/auth/csrf',
      'http://api.test/v1/cali/admin/media/sign',
      'https://api.cloudinary.com/v1_1/demo/image/upload',
      'http://api.test/v1/cali/admin/media',
    ]);
    const form = calls[2]?.body as FormData;
    expect(Object.fromEntries([...form.entries()].filter(([key]) => key !== 'file'))).toEqual({
      api_key: 'key',
      timestamp: '1800000000',
      folder: 'andavibe/cali',
      allowed_formats: 'jpg,png,webp',
      signature: 'abc',
    });
    expect(form.get('file')).toBeInstanceOf(Blob);
    expect(calls[3]?.body).toBe(JSON.stringify({ publicId: 'andavibe/cali/abc', ...FIELDS }));
  });

  it('never registers a file Cloudinary did not take', async () => {
    const refused = setup(new Response('{}', { status: 400 }), Response.json({}));
    const offline = setup(new TypeError('fetch failed'), Response.json({}));

    for (const { api, cloud, calls } of [refused, offline]) {
      await expect(uploadPhoto(api, 'cali', new Blob(['x']), FIELDS, cloud)).rejects.toMatchObject({
        code: 'upload_failed',
      });
      expect(calls.map((call) => call.url)).not.toContain('http://api.test/v1/cali/admin/media');
    }
  });
});

describe('uploadErrorText', () => {
  it('gives the reason the API gave, or a general text', () => {
    const tooLarge = new ApiError('validation_failed', 400, [
      { path: 'body.publicId', code: 'file_too_large' },
    ]);

    expect(uploadErrorText(tooLarge)).toBe(t.mediaErrors.file_too_large);
    expect(uploadErrorText(new ApiError('upload_failed', 0))).toBe(t.uploadFailed);
    expect(uploadErrorText(new TypeError('boom'))).toBe(t.uploadFailed);
  });
});
