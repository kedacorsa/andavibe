import type { MediaOutput } from '@andavibe/shared';
import { imageSrcSet, imageUrl } from '../lib/images';
import { Icon } from './icon';

interface Props {
  media: MediaOutput | null;
  /** Used when the photo has no alt text of its own. */
  fallbackAlt: string;
  /** The `sizes` attribute: how wide the slot is at each breakpoint. */
  sizes: string;
  /** Largest width the slot ever needs, in CSS pixels times the usual density. */
  maxWidth: number;
  className?: string;
  /** Only the first photo above the fold loads eagerly. */
  priority?: boolean;
}

/**
 * A Cloudinary photo with sizes for every screen and automatic format (docs/08-escalabilidad.md).
 * Without a photo, or without a cloud name, a dark block keeps the layout.
 */
export function Photo({
  media,
  fallbackAlt,
  sizes,
  maxWidth,
  className = '',
  priority = false,
}: Props) {
  const src = media ? imageUrl(media.publicId, Math.min(maxWidth, 960)) : null;
  if (!media || !src) {
    return (
      <div className={`flex items-center justify-center bg-dark text-accent ${className}`}>
        <Icon name="pin" className="h-8 w-8" />
      </div>
    );
  }
  return (
    <img
      src={src}
      srcSet={imageSrcSet(media.publicId, maxWidth) ?? undefined}
      sizes={sizes}
      alt={media.alt ?? fallbackAlt}
      width={media.width}
      height={media.height}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      // Its space is kept by width, height and the slot's aspect ratio; the color shows while
      // it loads.
      className={`bg-dark/10 object-cover ${className}`}
    />
  );
}
