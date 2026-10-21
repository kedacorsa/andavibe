import { media } from '@andavibe/db';
import { type Locale, type MediaOutput, mediaOutputSchema } from '@andavibe/shared';

/** Columns every media output needs, for select() with a left join. */
export const mediaColumns = {
  mediaPublicId: media.publicId,
  mediaWidth: media.width,
  mediaHeight: media.height,
  mediaKind: media.kind,
  mediaCredit: media.credit,
  mediaLicense: media.license,
  mediaSourceUrl: media.sourceUrl,
  mediaAltEs: media.altEs,
  mediaAltEn: media.altEn,
};

export interface MediaRow {
  mediaPublicId: string | null;
  mediaWidth: number | null;
  mediaHeight: number | null;
  mediaKind: string | null;
  mediaCredit: string | null;
  mediaLicense: string | null;
  mediaSourceUrl: string | null;
  mediaAltEs: string | null;
  mediaAltEn: string | null;
}

/** The public shape of an image, with the alt text in the locale or the other one. */
export function toMediaOutput(row: MediaRow, locale: Locale): MediaOutput | null {
  if (row.mediaPublicId === null) return null;
  const alt =
    locale === 'en' ? (row.mediaAltEn ?? row.mediaAltEs) : (row.mediaAltEs ?? row.mediaAltEn);
  return mediaOutputSchema.parse({
    publicId: row.mediaPublicId,
    width: row.mediaWidth,
    height: row.mediaHeight,
    kind: row.mediaKind,
    credit: row.mediaCredit,
    license: row.mediaLicense,
    sourceUrl: row.mediaSourceUrl,
    alt,
  });
}
