import { z } from 'zod';
import { MEDIA_KINDS, MEDIA_LICENSES, PLACE_KINDS } from '../constants/kinds';
import { CONTENT_STATUSES } from '../constants/statuses';
import { paginationSchema, slugSchema, uuidSchema } from './common';

// Input and output schemas of the place endpoints of the panel (docs/03-api.md). Strict
// objects: status, tenantId, createdBy and the like are rejected, never read (control 8).

export const PLACE_NAME_MAX = 120;
export const PLACE_SUMMARY_MAX = 160;
const LONG_TEXT_MAX = 2_000;
const SHORT_TEXT_MAX = 300;
export const MAX_PLACE_MEDIA = 20;

/** Plain text. An empty string clears the field. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();
}

const placeNameSchema = z.string().trim().min(1).max(PLACE_NAME_MAX);

const placeTextsInputSchema = z.strictObject({
  name: placeNameSchema.optional(),
  summary: optionalText(PLACE_SUMMARY_MAX),
  whyGo: optionalText(LONG_TEXT_MAX),
  howToGet: optionalText(LONG_TEXT_MAX),
  whatToDo: optionalText(LONG_TEXT_MAX),
  hoursText: optionalText(SHORT_TEXT_MAX),
  costText: optionalText(SHORT_TEXT_MAX),
  bestTime: optionalText(SHORT_TEXT_MAX),
  safetyTip: optionalText(LONG_TEXT_MAX),
});

export const pointInputSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const placeFieldsSchema = {
  categoryId: uuidSchema.nullable().optional(),
  zoneId: uuidSchema.nullable().optional(),
  location: pointInputSchema.nullable().optional(),
  address: optionalText(SHORT_TEXT_MAX),
  isIconic: z.boolean().optional(),
  isFree: z.boolean().optional(),
  visitMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullable()
    .optional(),
  websiteUrl: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable()
    .optional(),
  /** Minutes by car from the city. Getaways only (D-052). */
  travelMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .nullable()
    .optional(),
};

/** A draft needs only its Spanish name; everything else can come later (D-036). */
export const createPlaceInputSchema = z.strictObject({
  /** Fixed at creation (D-053). Stops are created from the route editor. */
  kind: z.enum(PLACE_KINDS).default('place'),
  translations: z.strictObject({
    es: placeTextsInputSchema.extend({ name: placeNameSchema }),
    en: placeTextsInputSchema.optional(),
  }),
  ...placeFieldsSchema,
});

export const updatePlaceInputSchema = z
  .strictObject({
    slug: slugSchema.optional(),
    translations: z
      .strictObject({ es: placeTextsInputSchema.optional(), en: placeTextsInputSchema.optional() })
      .optional(),
    ...placeFieldsSchema,
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'nothing to change',
  });

/** Photos of a place, in order. At most one cover (docs/02-modelo-de-datos.md). */
export const placeMediaInputSchema = z
  .strictObject({
    items: z
      .array(z.strictObject({ mediaId: uuidSchema, isCover: z.boolean().default(false) }))
      .max(MAX_PLACE_MEDIA),
  })
  .refine((input) => input.items.filter((item) => item.isCover).length <= 1, {
    message: 'one cover at most',
    path: ['items'],
  })
  .refine((input) => new Set(input.items.map((item) => item.mediaId)).size === input.items.length, {
    message: 'repeated media',
    path: ['items'],
  });

export const adminPlacesQuerySchema = paginationSchema.extend({
  status: z.enum(CONTENT_STATUSES).optional(),
  kind: z.enum(PLACE_KINDS).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export const idParamsSchema = z.object({ id: uuidSchema });

// Outputs

const pointOutputSchema = z.object({ lat: z.number(), lng: z.number() });

export const adminPlaceTextsOutputSchema = z.object({
  name: z.string(),
  summary: z.string().nullable(),
  whyGo: z.string().nullable(),
  howToGet: z.string().nullable(),
  whatToDo: z.string().nullable(),
  hoursText: z.string().nullable(),
  costText: z.string().nullable(),
  bestTime: z.string().nullable(),
  safetyTip: z.string().nullable(),
});

export const publishIssueSchema = z.object({
  path: z.string(),
  code: z.enum(['required', 'real_photo_required', 'min_stops', 'stop_not_published']),
});

export const adminPlaceMediaOutputSchema = z.object({
  mediaId: z.uuid(),
  position: z.number().int(),
  isCover: z.boolean(),
  publicId: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  kind: z.enum(MEDIA_KINDS),
  credit: z.string(),
  license: z.enum(MEDIA_LICENSES),
  sourceUrl: z.string().nullable(),
  altEs: z.string().nullable(),
  altEn: z.string().nullable(),
});

export const adminPlaceOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  kind: z.enum(PLACE_KINDS),
  status: z.enum(CONTENT_STATUSES),
  categoryId: z.uuid().nullable(),
  zoneId: z.uuid().nullable(),
  location: pointOutputSchema.nullable(),
  address: z.string().nullable(),
  isIconic: z.boolean(),
  isFree: z.boolean(),
  visitMinutes: z.number().int().nullable(),
  travelMinutes: z.number().int().nullable(),
  websiteUrl: z.string().nullable(),
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  translations: z.object({
    es: adminPlaceTextsOutputSchema.nullable(),
    en: adminPlaceTextsOutputSchema.nullable(),
  }),
  media: z.array(adminPlaceMediaOutputSchema),
  /** What publishing still needs; empty when the place can be published (D-036). */
  missing: z.array(publishIssueSchema),
});

export const adminPlaceSummaryOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  kind: z.enum(PLACE_KINDS),
  status: z.enum(CONTENT_STATUSES),
  name: z.string(),
  publishedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

export type CreatePlaceInput = z.output<typeof createPlaceInputSchema>;
export type UpdatePlaceInput = z.output<typeof updatePlaceInputSchema>;
export type PlaceMediaInput = z.output<typeof placeMediaInputSchema>;
export type AdminPlacesQuery = z.output<typeof adminPlacesQuerySchema>;
export type AdminPlace = z.infer<typeof adminPlaceOutputSchema>;
export type AdminPlaceSummary = z.infer<typeof adminPlaceSummaryOutputSchema>;
export type PublishIssue = z.infer<typeof publishIssueSchema>;
