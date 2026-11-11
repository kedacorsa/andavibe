const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

/**
 * The Cloudinary address of an image at a given width, in an automatic format. Null when
 * the panel runs without a Cloudinary account, as in local work: screens then show the
 * credit without the picture.
 */
export function imageUrl(publicId: string, width: number): string | null {
  if (!cloudName) return null;
  const path = publicId.split('/').map(encodeURIComponent).join('/');
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/c_limit,w_${String(width)},f_auto,q_auto/${path}`;
}
