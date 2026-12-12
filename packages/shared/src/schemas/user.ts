import { z } from 'zod';
import { FAVORITE_TYPES, PLACE_KINDS } from '../constants/kinds';
import { mediaOutputSchema } from './public';

// What a signed-in visitor keeps in a city: favorites and "ya fui" (D-080).

/** `/v1/{city}/me/favorites/{type}/{id}` */
export const favoriteParamsSchema = z.object({
  type: z.enum(FAVORITE_TYPES),
  id: z.uuid(),
});

/** `/v1/{city}/me/visits/{placeId}` */
export const visitParamsSchema = z.object({ placeId: z.uuid() });

const savedTarget = {
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  summary: z.string().nullable(),
  cover: mediaOutputSchema.nullable(),
};

/** A favorite in `GET /v1/{city}/me/favorites`. Only places have a kind; routes send null. */
export const savedItemOutputSchema = z.object({
  type: z.enum(FAVORITE_TYPES),
  ...savedTarget,
  kind: z.enum(PLACE_KINDS).nullable(),
  savedAt: z.iso.datetime({ offset: true }),
});

/** A place in `GET /v1/{city}/me/visits`. */
export const visitedItemOutputSchema = z.object({
  ...savedTarget,
  kind: z.enum(PLACE_KINDS),
  visitedAt: z.iso.datetime({ offset: true }),
});

export const savedStateOutputSchema = z.object({ saved: z.boolean() });
export const visitedStateOutputSchema = z.object({ visited: z.boolean() });

export type FavoriteParams = z.infer<typeof favoriteParamsSchema>;
export type SavedItem = z.infer<typeof savedItemOutputSchema>;
export type VisitedItem = z.infer<typeof visitedItemOutputSchema>;
