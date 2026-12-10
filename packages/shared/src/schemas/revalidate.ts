import { z } from 'zod';

// The page cache of the web is tagged per city (D-071). The API names the tags when public
// content changes, and the web expires them: both build them here, so they always match.

export const CACHE_TAG_KINDS = ['content', 'catalogs', 'city'] as const;
export type CacheTagKind = (typeof CACHE_TAG_KINDS)[number];

/** `cali:content`: places and routes, in lists and pages. */
export function cacheTag(city: string, kind: CacheTagKind): string {
  return `${city}:${kind}`;
}

/** Tags that one change can expire at most: every city of a category change, three each. */
export const MAX_REVALIDATE_TAGS = 300;

const cacheTagSchema = z
  .string()
  .regex(new RegExp(`^[a-z0-9]+(?:-[a-z0-9]+)*:(?:${CACHE_TAG_KINDS.join('|')})$`), {
    error: 'invalid_tag',
  });

/** Body of POST {web}/api/revalidate. */
export const revalidateInputSchema = z.strictObject({
  tags: z.array(cacheTagSchema).min(1).max(MAX_REVALIDATE_TAGS),
});

export type RevalidateInput = z.infer<typeof revalidateInputSchema>;
