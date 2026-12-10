import type { PlaceDetail } from '@andavibe/shared';
import { useTranslations } from 'next-intl';
import { Photo } from '../../components/photo';

type Media = PlaceDetail['media'];

/** Cell of a side photo, so one to four of them always fill the right half. */
export function sideCell(count: number, index: number): string {
  if (count === 1) return 'col-span-2 row-span-2';
  if (count === 2 || (count === 3 && index === 0)) return 'col-span-2';
  return '';
}

/**
 * Phones: photos side by side, swiped one at a time. From tablets up: the cover large with
 * up to four beside it. Every photo shows its credit (docs/10-contenido.md).
 */
export function PlaceGallery({ name, media }: { name: string; media: Media }) {
  const t = useTranslations('place');
  const photos = [...media].sort((a, b) => Number(b.isCover) - Number(a.isCover));
  if (photos.length === 0) {
    return (
      <Photo
        media={null}
        fallbackAlt={name}
        sizes="100vw"
        maxWidth={960}
        className="aspect-[16/10] w-full md:rounded-2xl"
      />
    );
  }
  const [cover, ...rest] = photos;
  const side = rest.slice(0, 4);

  return (
    <div role="group" aria-label={t('gallery', { name })}>
      {/* Swiped on phones; focusable so the keyboard can scroll it too. */}
      <div
        role="region"
        aria-label={t('swipe')}
        tabIndex={0}
        className="scrollbar-none relative flex snap-x snap-mandatory overflow-x-auto md:hidden"
      >
        <ul className="contents">
          {photos.map((photo, index) => (
            <li key={photo.publicId} className="w-full shrink-0 snap-center">
              <figure>
                <Photo
                  media={photo}
                  fallbackAlt={name}
                  sizes="100vw"
                  maxWidth={960}
                  priority={index === 0}
                  className="aspect-[4/3] w-full"
                />
                <figcaption className="flex justify-between gap-2 px-4 pt-1 text-xs text-dark/80">
                  <span>{t('credit', { credit: photo.credit })}</span>
                  <span aria-hidden="true">
                    {t('photoCount', { index: index + 1, total: photos.length })}
                  </span>
                  <span className="sr-only">
                    {t('photoOf', { index: index + 1, total: photos.length })}
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden h-[26rem] grid-cols-4 grid-rows-2 gap-2 overflow-hidden rounded-2xl md:grid">
        {cover ? (
          <figure className={side.length > 0 ? 'col-span-2 row-span-2' : 'col-span-4 row-span-2'}>
            <Photo
              media={cover}
              fallbackAlt={name}
              sizes="(min-width: 1152px) 576px, 50vw"
              maxWidth={1280}
              className="h-full w-full"
            />
            <figcaption className="sr-only">{t('credit', { credit: cover.credit })}</figcaption>
          </figure>
        ) : null}
        {side.map((photo, index) => (
          <figure key={photo.publicId} className={sideCell(side.length, index)}>
            <Photo
              media={photo}
              fallbackAlt={name}
              sizes="(min-width: 1152px) 288px, 25vw"
              maxWidth={640}
              className="h-full w-full"
            />
            <figcaption className="sr-only">{t('credit', { credit: photo.credit })}</figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-1 hidden text-xs text-dark/80 md:block">
        {[...new Set(photos.map((photo) => t('credit', { credit: photo.credit })))].join(' · ')}
      </p>
    </div>
  );
}
