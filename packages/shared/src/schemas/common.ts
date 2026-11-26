import { z } from 'zod';
import { LOCALES } from '../constants/locales';

export const localeSchema = z.enum(LOCALES);

export const uuidSchema = z.uuid();

/** Lowercase words joined by single hyphens: `cristo-rey`. Slugs are never translated. */
export const slugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/**
 * The body of a write that takes none, such as publishing or signing out. Strict, so a body
 * with any field is a 400 and every endpoint has its schema (control 14).
 */
export const emptyBodySchema = z.strictObject({});

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/**
 * Most items a short panel list sends without paging: team, zones and the catalogs of the
 * forms (D-062). A city has a handful; the cap keeps a mistake from becoming a huge answer.
 */
export const MAX_SHORT_LIST = 200;

/** Query string pagination. A limit above the maximum is lowered to it, not rejected (control 17). */
export const paginationSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(DEFAULT_PAGE_SIZE)
    .transform((limit) => Math.min(limit, MAX_PAGE_SIZE)),
  cursor: z.string().min(1).max(500).optional(),
});

export type Pagination = z.infer<typeof paginationSchema>;
