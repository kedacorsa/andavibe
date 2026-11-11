import { imageUrl } from '../../lib/images';
import { messages } from '../../lib/messages';

interface Props {
  publicId: string;
  credit: string;
  kind: 'photo' | 'illustration';
  width: number;
  className?: string;
}

/**
 * A picture of the library with its credit. Without a Cloudinary account there is no
 * picture to load, so the frame shows only the text.
 */
export function Photo({ publicId, credit, kind, width, className = '' }: Props) {
  const t = messages.placeForm;
  const src = imageUrl(publicId, width);
  return (
    <figure className={className}>
      {src ? (
        <img src={src} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-md bg-dark/10 p-2 text-center text-xs break-all text-dark/70">
          {publicId.split('/').at(-1)}
        </div>
      )}
      <figcaption className="mt-1 text-xs text-dark/80">
        {t.kinds[kind]} · {t.previewCredit.replace('{credit}', credit)}
      </figcaption>
    </figure>
  );
}
