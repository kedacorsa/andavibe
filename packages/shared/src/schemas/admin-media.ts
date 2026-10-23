import { z } from 'zod';
import { MEDIA_FORMATS, MEDIA_KINDS, MEDIA_LICENSES } from '../constants/kinds';
import { paginationSchema } from './common';

// Media of the panel (docs/03-api.md, D-038). The browser uploads straight to Cloudinary
// with a signature from the API, then registers the image here with credit and license.

const CREDIT_MAX = 200;
const ALT_MAX = 300;

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();
}

/** Without credit and license an image is not stored (docs/10-contenido.md, "Fotos"). */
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
  altEs: optionalText(ALT_MAX),
  altEn: optionalText(ALT_MAX),
});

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
  createdAt: z.iso.datetime(),
});

export type RegisterMediaInput = z.output<typeof registerMediaInputSchema>;
export type AdminMediaQuery = z.output<typeof adminMediaQuerySchema>;
export type MediaLibraryItem = z.infer<typeof mediaLibraryItemSchema>;
