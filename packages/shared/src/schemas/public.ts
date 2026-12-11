import { z } from 'zod';
import {
  CATEGORY_KINDS,
  MEDIA_KINDS,
  MEDIA_LICENSES,
  PLACE_KINDS,
  ROUTE_MODES,
} from '../constants/kinds';
import { localeSchema, paginationSchema, slugSchema } from './common';
import { tenantThemeSchema } from './theme';

// Input and output schemas of the public read endpoints (docs/03-api.md). The API accepts
// only the input fields and answers only the output fields.

const booleanParam = z.enum(['true', 'false']).transform((value) => value === 'true');

export const MAX_RADIUS_METERS = 50_000;

/** `near=lat,lng`, the order used in the URL: `near=3.45,-76.53`. */
export const nearParamSchema = z
  .string()
  .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/)
  .transform((value) => {
    const [lat, lng] = value.split(',').map(Number) as [number, number];
    return { lat, lng };
  })
  .pipe(
    z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }),
  );

export const localeQuerySchema = z.object({ locale: localeSchema.optional() });

export const listQuerySchema = paginationSchema.extend({ locale: localeSchema.optional() });

export const categoriesQuerySchema = listQuerySchema.extend({
  kind: z.enum(CATEGORY_KINDS).optional(),
});

export const placesQuerySchema = listQuerySchema
  .extend({
    kind: z.enum(['place', 'getaway']).default('place'),
    category: slugSchema.optional(),
    zone: slugSchema.optional(),
    iconic: booleanParam.optional(),
    free: booleanParam.optional(),
    near: nearParamSchema.optional(),
    radius: z.coerce.number().int().min(1).max(MAX_RADIUS_METERS).optional(),
  })
  .refine((query) => query.radius === undefined || query.near !== undefined, {
    path: ['radius'],
    error: 'radius requires near',
  });

export const slugParamsSchema = z.object({ slug: slugSchema });

export const SEARCH_QUERY_LENGTH = { min: 2, max: 80 } as const;
export const SEARCH_LIMIT = { default: 20, max: 50 } as const;

/** `GET /v1/{city}/search` (D-067). No cursor: the best matches only. */
export const searchQuerySchema = z.object({
  q: z.string().trim().min(SEARCH_QUERY_LENGTH.min).max(SEARCH_QUERY_LENGTH.max),
  locale: localeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(SEARCH_LIMIT.max).default(SEARCH_LIMIT.default),
});

export type PlacesQuery = z.output<typeof placesQuerySchema>;

// Outputs

/** `{ "data": ... }`, the success envelope of every answer (docs/03-api.md). */
export function dataEnvelope<T extends z.ZodType>(schema: T) {
  return z.object({ data: schema });
}

/** A page of a list: `{ "data": [...], "page": { "nextCursor", "limit" } }` (docs/03-api.md). */
export function pageEnvelope<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.object({ nextCursor: z.string().nullable(), limit: z.number().int() }),
  });
}

const pointSchema = z.object({ lat: z.number(), lng: z.number() });

export const mediaOutputSchema = z.object({
  publicId: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  kind: z.enum(MEDIA_KINDS),
  credit: z.string(),
  license: z.enum(MEDIA_LICENSES),
  sourceUrl: z.string().nullable(),
  alt: z.string().nullable(),
});

export const tenantSummaryOutputSchema = z.object({
  slug: z.string(),
  name: z.string(),
  defaultLocale: localeSchema,
  locales: z.array(localeSchema),
});

export const cityConfigOutputSchema = tenantSummaryOutputSchema.extend({
  timezone: z.string(),
  center: pointSchema,
  defaultZoom: z.number().int(),
  theme: tenantThemeSchema,
});

export const categoryOutputSchema = z.object({
  // The panel sends it as categoryId (D-045).
  id: z.uuid(),
  slug: z.string(),
  kind: z.enum(CATEGORY_KINDS),
  icon: z.string().nullable(),
  name: z.string(),
  fallback: z.boolean(),
});

export const zoneOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  fallback: z.boolean(),
});

export const placeSummaryOutputSchema = z.object({
  slug: z.string(),
  kind: z.enum(PLACE_KINDS),
  name: z.string(),
  summary: z.string().nullable(),
  category: z.string(),
  zone: z.string().nullable(),
  location: pointSchema,
  isIconic: z.boolean(),
  isFree: z.boolean(),
  // Getaways show the time from the city on their cards (docs/04-pantallas.md).
  travelMinutes: z.number().int().nullable(),
  cover: mediaOutputSchema.nullable(),
  distanceMeters: z.number().optional(),
  fallback: z.boolean(),
});

export const placeDetailOutputSchema = placeSummaryOutputSchema
  .omit({ distanceMeters: true, cover: true })
  .extend({
    // Favorites and visits name their target by id (D-080).
    id: z.uuid(),
    whyGo: z.string().nullable(),
    howToGet: z.string().nullable(),
    whatToDo: z.string().nullable(),
    hoursText: z.string().nullable(),
    costText: z.string().nullable(),
    bestTime: z.string().nullable(),
    safetyTip: z.string().nullable(),
    address: z.string().nullable(),
    visitMinutes: z.number().int().nullable(),
    websiteUrl: z.string().nullable(),
    media: z.array(mediaOutputSchema.extend({ isCover: z.boolean() })),
    routes: z.array(z.object({ slug: z.string(), name: z.string() })),
  });

export const routeSummaryOutputSchema = z.object({
  slug: z.string(),
  mode: z.enum(ROUTE_MODES),
  name: z.string(),
  summary: z.string().nullable(),
  durationMinutes: z.number().int().nullable(),
  distanceKm: z.number().nullable(),
  stopCount: z.number().int(),
  cover: mediaOutputSchema.nullable(),
  fallback: z.boolean(),
});

export const routeDetailOutputSchema = routeSummaryOutputSchema.extend({
  id: z.uuid(),
  description: z.string().nullable(),
  stops: z.array(
    z.object({
      position: z.number().int(),
      place: z.object({
        slug: z.string(),
        kind: z.enum(PLACE_KINDS),
        name: z.string(),
        location: pointSchema,
      }),
      note: z.string().nullable(),
    }),
  ),
});

export const searchResultOutputSchema = z.object({
  type: z.enum(['place', 'route']),
  slug: z.string(),
  // Only places have a kind; routes send null.
  kind: z.enum(PLACE_KINDS).nullable(),
  name: z.string(),
  summary: z.string().nullable(),
  cover: mediaOutputSchema.nullable(),
  fallback: z.boolean(),
});

export type SearchQuery = z.output<typeof searchQuerySchema>;
export type SearchResult = z.infer<typeof searchResultOutputSchema>;
export type MediaOutput = z.infer<typeof mediaOutputSchema>;
export type PlaceSummary = z.infer<typeof placeSummaryOutputSchema>;
export type PlaceDetail = z.infer<typeof placeDetailOutputSchema>;
export type RouteSummary = z.infer<typeof routeSummaryOutputSchema>;
export type RouteDetail = z.infer<typeof routeDetailOutputSchema>;
export type CategoryOutput = z.infer<typeof categoryOutputSchema>;
export type CityConfig = z.infer<typeof cityConfigOutputSchema>;
export type ZoneOutput = z.infer<typeof zoneOutputSchema>;

/** What a visitor can count from the site; `save` is counted by the API itself (D-082). */
export const PUBLIC_INTERACTION_KINDS = ['view', 'directions', 'share'] as const;

/** `POST /v1/{city}/interactions`. Events join with the agenda in sprint 6. */
export const interactionInputSchema = z.strictObject({
  targetType: z.enum(['place', 'route']),
  targetId: z.uuid(),
  kind: z.enum(PUBLIC_INTERACTION_KINDS),
});
export type InteractionInput = z.infer<typeof interactionInputSchema>;
