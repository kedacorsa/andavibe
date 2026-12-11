import { z } from 'zod';
import { CATEGORY_KINDS } from '../constants/kinds';
import { LOCALES } from '../constants/locales';
import { TENANT_STATUSES } from '../constants/statuses';
import { RESERVED_CITY_SLUGS } from '../constants/tenants';
import { pointInputSchema } from './admin-places';
import { localeSchema, paginationSchema, slugSchema } from './common';
import { tenantThemeSchema } from './theme';

// Superadmin endpoints under /v1/admin (docs/03-api.md, "Superadmin").

/** The same rule create_tenant applies in the database (migration 0009, D-050). */
export const citySlugSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .refine((slug) => !(RESERVED_CITY_SLUGS as readonly string[]).includes(slug), {
    error: 'reserved',
  });

const cityNameSchema = z.string().trim().min(1).max(100);

function isValidIanaTimeZone(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidIanaTimeZone, { error: 'invalid_timezone' });

const localesSchema = z
  .array(localeSchema)
  .min(1)
  .max(LOCALES.length)
  .refine((locales) => new Set(locales).size === locales.length, { error: 'repeated' });

/** A new city starts in draft and empty (D-050). */
export const createTenantInputSchema = z
  .strictObject({
    slug: citySlugSchema,
    name: cityNameSchema,
    timezone: timezoneSchema,
    center: pointInputSchema,
    defaultZoom: z.number().int().min(1).max(20),
    locales: localesSchema,
    defaultLocale: localeSchema,
    theme: tenantThemeSchema,
  })
  .refine((input) => input.locales.includes(input.defaultLocale), {
    error: 'default locale not in locales',
    path: ['defaultLocale'],
  });

export const updateTenantInputSchema = z
  .strictObject({
    name: cityNameSchema.optional(),
    timezone: timezoneSchema.optional(),
    status: z.enum(TENANT_STATUSES).optional(),
  })
  .refine((input) => Object.keys(input).length > 0, { error: 'nothing to change' });

export const platformTenantOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  status: z.enum(TENANT_STATUSES),
  timezone: z.string(),
  locales: z.array(localeSchema),
  defaultLocale: localeSchema,
  createdAt: z.iso.datetime(),
});

const categoryNameSchema = z.string().trim().min(1).max(80);
const iconSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(40);

/** Category names are visible text, so both languages are required. */
export const createCategoryInputSchema = z.strictObject({
  kind: z.enum(CATEGORY_KINDS),
  slug: slugSchema,
  icon: iconSchema.nullable().optional(),
  position: z.number().int().min(0).max(1_000).default(0),
  names: z.strictObject({ es: categoryNameSchema, en: categoryNameSchema }),
});

/** The kind never changes: places and events already point to the category. */
export const updateCategoryInputSchema = z
  .strictObject({
    slug: slugSchema.optional(),
    icon: iconSchema.nullable().optional(),
    position: z.number().int().min(0).max(1_000).optional(),
    names: z
      .strictObject({ es: categoryNameSchema.optional(), en: categoryNameSchema.optional() })
      .optional(),
  })
  .refine((input) => Object.keys(input).length > 0, { error: 'nothing to change' });

export const platformCategoriesQuerySchema = paginationSchema.extend({
  kind: z.enum(CATEGORY_KINDS).optional(),
});

export const platformCategoryOutputSchema = z.object({
  id: z.uuid(),
  kind: z.enum(CATEGORY_KINDS),
  slug: z.string(),
  icon: z.string().nullable(),
  position: z.number().int(),
  names: z.object({ es: z.string().nullable(), en: z.string().nullable() }),
});

export type CreateTenantInput = z.output<typeof createTenantInputSchema>;
export type UpdateTenantInput = z.output<typeof updateTenantInputSchema>;
export type PlatformTenant = z.infer<typeof platformTenantOutputSchema>;
export type CreateCategoryInput = z.output<typeof createCategoryInputSchema>;
export type UpdateCategoryInput = z.output<typeof updateCategoryInputSchema>;
export type PlatformCategoriesQuery = z.output<typeof platformCategoriesQuerySchema>;
export type PlatformCategory = z.infer<typeof platformCategoryOutputSchema>;
