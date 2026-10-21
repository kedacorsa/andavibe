import { z } from 'zod';

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

// The family ends up inside CSS, so only letters, digits, spaces and hyphens are allowed.
const fontSchema = z.strictObject({
  family: z
    .string()
    .min(1)
    .max(60)
    .regex(/^[A-Za-z0-9 -]+$/),
  weight: z.number().int().min(100).max(900).multipleOf(100),
});

/** Shape of tenants.theme. Every city carries a full theme (D-024). */
export const tenantThemeSchema = z.strictObject({
  colors: z.strictObject({
    primary: hexColorSchema,
    accent: hexColorSchema,
    dark: hexColorSchema,
    background: hexColorSchema,
    cta: hexColorSchema,
  }),
  fonts: z.strictObject({
    heading: fontSchema,
    body: fontSchema,
  }),
});

export type TenantTheme = z.infer<typeof tenantThemeSchema>;
