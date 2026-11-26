import type { ReactNode } from 'react';
import { Button } from '../../components/button';
import { messages } from '../../lib/messages';
import { movePhoto, type PhotoDraft, setCover } from './place-form-model';
import { Photo } from './photo';

interface Props {
  photos: PhotoDraft[];
  onChange: (photos: PhotoDraft[]) => void;
  /** The library picker and the upload form. Null until the draft is saved once. */
  sources: ReactNode | null;
  /** Shown when there are no photos yet. */
  emptyText: string;
}

/** The photos of the place, in the order of the page, with one cover. */
export function PhotosField({ photos, onChange, sources, emptyText }: Props) {
  const t = messages.placeForm;
  return (
    <fieldset className="mb-8" id="field-media-cover">
      <legend className="mb-4 font-heading text-xl font-extrabold">{t.photos}</legend>
      {sources === null ? <p className="text-sm text-dark/80">{t.photosAfterSave}</p> : null}
      {sources !== null && photos.length === 0 ? <p className="mb-4 text-sm">{emptyText}</p> : null}
      <ol className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo, index) => (
          <li key={photo.mediaId} className="rounded-md border border-dark/15 bg-white p-3">
            <Photo {...photo} width={400} />
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              {photo.isCover ? (
                <span className="rounded-full bg-primary/15 px-2 py-1 font-semibold">
                  {t.cover}
                </span>
              ) : (
                <Button
                  variant="plain"
                  className="px-2 py-1"
                  onClick={() => {
                    onChange(setCover(photos, photo.mediaId));
                  }}
                >
                  {t.makeCover}
                </Button>
              )}
              <Button
                variant="plain"
                className="px-2 py-1"
                disabled={index === 0}
                onClick={() => {
                  onChange(movePhoto(photos, index, -1));
                }}
              >
                {t.moveUp}
              </Button>
              <Button
                variant="plain"
                className="px-2 py-1"
                disabled={index === photos.length - 1}
                onClick={() => {
                  onChange(movePhoto(photos, index, 1));
                }}
              >
                {t.moveDown}
              </Button>
              <Button
                variant="plain"
                className="px-2 py-1"
                onClick={() => {
                  onChange(photos.filter((other) => other.mediaId !== photo.mediaId));
                }}
              >
                {t.remove}
              </Button>
            </div>
          </li>
        ))}
      </ol>
      {sources}
    </fieldset>
  );
}
