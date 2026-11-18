import {
  MAX_MEDIA_BYTES,
  type MediaKind,
  type MediaLibraryItem,
  type MediaLicense,
} from '@andavibe/shared';
import { type ApiClient, ApiError } from '../../lib/api';
import { messages } from '../../lib/messages';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** For the file input. The API checks the real file again with Cloudinary (D-038). */
export const ACCEPT = ACCEPTED_TYPES.join(',');

export interface UploadFields {
  kind: MediaKind;
  credit: string;
  license: MediaLicense;
  altEs: string;
  altEn: string;
}

interface SignedUpload {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
}

/**
 * Why a file cannot be uploaded, before sending anything. A comfort check: the limits are
 * enforced by the API when the image is registered.
 */
export function fileProblem(
  file: { type: string; size: number } | null,
  fields: Pick<UploadFields, 'credit' | 'altEs' | 'altEn'>,
): string | null {
  const t = messages.placeForm;
  if (!file || !ACCEPTED_TYPES.includes(file.type)) return t.fileType;
  if (file.size > MAX_MEDIA_BYTES) return t.fileTooLarge;
  if (fields.credit.trim() === '') return t.creditRequired;
  // Every image carries a description in both languages (D-048).
  if (fields.altEs.trim() === '' || fields.altEn.trim() === '') return t.altRequired;
  return null;
}

/** The text for a failed upload: the API's reason when it gives one. */
export function uploadErrorText(error: unknown): string {
  const t = messages.placeForm;
  if (error instanceof ApiError) {
    const reason = error.details.find((detail) => detail.code in t.mediaErrors)?.code;
    if (reason) return t.mediaErrors[reason as keyof typeof t.mediaErrors];
  }
  return t.uploadFailed;
}

/**
 * Uploads a photo in the three steps of docs/03-api.md: the API signs, the browser sends
 * the file straight to Cloudinary, and the API registers it with credit, license and
 * alternative text.
 */
export async function uploadPhoto(
  api: ApiClient,
  city: string,
  file: Blob,
  fields: UploadFields,
  fetchFn: typeof fetch = fetch,
): Promise<MediaLibraryItem> {
  const base = `/v1/${encodeURIComponent(city)}/admin/media`;
  const { data: signed } = await api.post<{ data: SignedUpload }>(`${base}/sign`);
  const form = new FormData();
  form.set('file', file);
  form.set('api_key', signed.apiKey);
  form.set('timestamp', String(signed.timestamp));
  form.set('folder', signed.folder);
  form.set('allowed_formats', signed.allowedFormats);
  form.set('signature', signed.signature);
  const res = await fetchFn(signed.uploadUrl, { method: 'POST', body: form }).catch(() => null);
  if (!res?.ok) throw new ApiError('upload_failed', res?.status ?? 0);
  const { public_id: publicId } = (await res.json()) as { public_id: string };
  const { data } = await api.post<{ data: MediaLibraryItem }>(base, { publicId, ...fields });
  return data;
}
