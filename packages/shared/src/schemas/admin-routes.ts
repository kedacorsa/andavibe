import { z } from 'zod';
import { MEDIA_KINDS, PLACE_KINDS, ROUTE_MODES } from '../constants/kinds';
import { CONTENT_STATUSES } from '../constants/statuses';
import { publishIssueSchema } from './admin-places';
import { paginationSchema, slugSchema, uuidSchema } from './common';

// Input and output schemas of the route endpoints of the panel (docs/03-api.md). Strict
// objects, as in places: status and the like change only through their own endpoint.

export const ROUTE_NAME_MAX = 120;
export const ROUTE_SUMMARY_MAX = 160;
const DESCRIPTION_MAX = 2_000;
export const STOP_NOTE_MAX = 500;
export const MAX_ROUTE_STOPS = 30;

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

const routeNameSchema = z.string().trim().min(1).max(ROUTE_NAME_MAX);

const routeTextsInputSchema = z.strictObject({
  name: routeNameSchema.optional(),
  summary: optionalText(ROUTE_SUMMARY_MAX),
  description: optionalText(DESCRIPTION_MAX),
});

const routeFieldsSchema = {
  mode: z.enum(ROUTE_MODES).optional(),
  durationMinutes: z
    .number()
    .int()
    .min(1)
    .max(7 * 24 * 60)
    .nullable()
    .optional(),
  /** Saved with two decimals. */
  distanceKm: z.number().min(0.01).max(9_999).nullable().optional(),
  /** The cover may be an illustration (docs/10-contenido.md). */
  coverMediaId: uuidSchema.nullable().optional(),
};

/** A draft needs only its Spanish name. It walks until told otherwise. */
export const createRouteInputSchema = z.strictObject({
  translations: z.strictObject({
    es: routeTextsInputSchema.extend({ name: routeNameSchema }),
    en: routeTextsInputSchema.optional(),
  }),
  ...routeFieldsSchema,
  mode: z.enum(ROUTE_MODES).default('walk'),
});

export const updateRouteInputSchema = z
  .strictObject({
    slug: slugSchema.optional(),
    translations: z
      .strictObject({ es: routeTextsInputSchema.optional(), en: routeTextsInputSchema.optional() })
      .optional(),
    ...routeFieldsSchema,
  })
  .refine((input) => Object.keys(input).length > 0, { message: 'nothing to change' });

const stopNoteSchema = z
  .string()
  .trim()
  .max(STOP_NOTE_MAX)
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

/** The stops of a route, in order (D-051). A place appears once. */
export const routeStopsInputSchema = z
  .strictObject({
    items: z
      .array(
        z.strictObject({
          placeId: uuidSchema,
          note: z.strictObject({ es: stopNoteSchema, en: stopNoteSchema }).default({}),
        }),
      )
      .max(MAX_ROUTE_STOPS),
  })
  .refine((input) => new Set(input.items.map((item) => item.placeId)).size === input.items.length, {
    message: 'repeated place',
    path: ['items'],
  });

export const adminRoutesQuerySchema = paginationSchema.extend({
  status: z.enum(CONTENT_STATUSES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

// Outputs

const pointOutputSchema = z.object({ lat: z.number(), lng: z.number() });

export const adminRouteTextsOutputSchema = z.object({
  name: z.string(),
  summary: z.string().nullable(),
  description: z.string().nullable(),
});

export const adminRouteStopOutputSchema = z.object({
  id: z.uuid(),
  position: z.number().int(),
  note: z.object({ es: z.string().nullable(), en: z.string().nullable() }),
  place: z.object({
    id: z.uuid(),
    slug: z.string(),
    kind: z.enum(PLACE_KINDS),
    status: z.enum(CONTENT_STATUSES),
    name: z.string(),
    location: pointOutputSchema.nullable(),
  }),
});

export const adminRouteOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  status: z.enum(CONTENT_STATUSES),
  mode: z.enum(ROUTE_MODES),
  durationMinutes: z.number().int().nullable(),
  distanceKm: z.number().nullable(),
  cover: z
    .object({
      mediaId: z.uuid(),
      publicId: z.string(),
      kind: z.enum(MEDIA_KINDS),
      credit: z.string(),
      altEs: z.string().nullable(),
      altEn: z.string().nullable(),
    })
    .nullable(),
  publishedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  translations: z.object({
    es: adminRouteTextsOutputSchema.nullable(),
    en: adminRouteTextsOutputSchema.nullable(),
  }),
  stops: z.array(adminRouteStopOutputSchema),
  /** What publishing still needs; empty when the route can be published (D-052). */
  missing: z.array(publishIssueSchema),
});

export const adminRouteSummaryOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  status: z.enum(CONTENT_STATUSES),
  mode: z.enum(ROUTE_MODES),
  name: z.string(),
  stopCount: z.number().int(),
  publishedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});

export type CreateRouteInput = z.output<typeof createRouteInputSchema>;
export type UpdateRouteInput = z.output<typeof updateRouteInputSchema>;
export type RouteStopsInput = z.output<typeof routeStopsInputSchema>;
export type AdminRoutesQuery = z.output<typeof adminRoutesQuerySchema>;
export type AdminRoute = z.infer<typeof adminRouteOutputSchema>;
export type AdminRouteStop = z.infer<typeof adminRouteStopOutputSchema>;
export type AdminRouteSummary = z.infer<typeof adminRouteSummaryOutputSchema>;
