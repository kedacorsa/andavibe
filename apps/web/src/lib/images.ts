import { CLOUDINARY_CLOUD_NAME } from './config';

/**
 * Widths offered to the browser; it picks one by the slot size (docs/08-escalabilidad.md).
 * 800 covers a full-width phone photo at 1.75x (412 px wide needs 721), so the phone does not
 * download the 960 one.
 */
export const IMAGE_WIDTHS = [320, 480, 640, 800, 960, 1280] as const;

/**
 * The Cloudinary address of an image at a width, in the best format and quality for the
 * browser. Null without a cloud name, as in local work without an account.
 */
export function imageUrl(
  publicId: string,
  width: number,
  cloud = CLOUDINARY_CLOUD_NAME,
): string | null {
  if (!cloud) return null;
  const path = publicId.split('/').map(encodeURIComponent).join('/');
  return `https://res.cloudinary.com/${encodeURIComponent(cloud)}/image/upload/c_limit,w_${String(width)},f_auto,q_auto/${path}`;
}

/** `srcset` with every width up to the largest the slot needs. */
export function imageSrcSet(
  publicId: string,
  maxWidth: number,
  cloud = CLOUDINARY_CLOUD_NAME,
): string | null {
  if (!cloud) return null;
  return IMAGE_WIDTHS.filter((width) => width <= maxWidth)
    .map((width) => `${imageUrl(publicId, width, cloud) ?? ''} ${String(width)}w`)
    .join(', ');
}
