import { z } from 'zod';
import { MEDIA_FORMATS, MEDIA_KINDS, MEDIA_LICENSES } from '../constants/kinds';
import { paginationSchema } from './common';

// Media of the panel (docs/03-api.md, D-038). The browser uploads straight to Cloudinary
// with a signature from the API, then registers the image here with credit and license.

const CREDIT_MAX = 200;
export const MEDIA_ALT_MAX = 300;

/**
 * Without credit, license and alternative text in both languages an image is not stored
 * (docs/10-contenido.md, "Fotos", D-048).
 */
export const registerMediaInputSchema = z.strictObject({
  // Cloudinary ids: folders with slashes, no `..`. The API also checks the city folder.
  publicId: z
    .string()
    .min(1)
    .max(255)
    .regex(/^[\w\-./ ]+$/)
    .refine((id) => !id.includes('..'), { message: 'invalid public id' }),
  kind: z.enum(MEDIA_KINDS),
  credit: z.string().trim().min(1).max(CREDIT_MAX),
  license: z.enum(MEDIA_LICENSES),
  sourceUrl: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable()
    .optional(),
  altEs: z.string().trim().min(1).max(MEDIA_ALT_MAX),
  altEn: z.string().trim().min(1).max(MEDIA_ALT_MAX),
});

/** Edits what was said about an image; nothing required can be emptied (D-048). */
export const updateMediaInputSchema = z
  .strictObject({
    kind: z.enum(MEDIA_KINDS).optional(),
    credit: z.string().trim().min(1).max(CREDIT_MAX).optional(),
    license: z.enum(MEDIA_LICENSES).optional(),
    sourceUrl: z
      .url({ protocol: /^https?$/ })
      .max(500)
      .nullable()
      .optional(),
    altEs: z.string().trim().min(1).max(MEDIA_ALT_MAX).optional(),
    altEn: z.string().trim().min(1).max(MEDIA_ALT_MAX).optional(),
  })
  .refine((input) => Object.keys(input).length > 0, { message: 'nothing to change' });

export const adminMediaQuerySchema = paginationSchema.extend({
  kind: z.enum(MEDIA_KINDS).optional(),
});

// Outputs

export const mediaSignOutputSchema = z.object({
  uploadUrl: z.string(),
  apiKey: z.string(),
  timestamp: z.number().int(),
  folder: z.string(),
  allowedFormats: z.string(),
  signature: z.string(),
});

export const mediaLibraryItemSchema = z.object({
  id: z.uuid(),
  publicId: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  format: z.enum(MEDIA_FORMATS),
  bytes: z.number().int(),
  kind: z.enum(MEDIA_KINDS),
  credit: z.string(),
  license: z.enum(MEDIA_LICENSES),
  sourceUrl: z.string().nullable(),
  altEs: z.string().nullable(),
  altEn: z.string().nullable(),
  /** Who uploaded it: an editor deletes only their own (docs/05-permisos.md). */
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
});

export type RegisterMediaInput = z.output<typeof registerMediaInputSchema>;
export type UpdateMediaInput = z.output<typeof updateMediaInputSchema>;
export type AdminMediaQuery = z.output<typeof adminMediaQuerySchema>;
export type MediaLibraryItem = z.infer<typeof mediaLibraryItemSchema>;
