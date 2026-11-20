import { z } from 'zod';
import { LOCALES } from '../constants/locales';
import { MEDIA_KINDS, PLACE_KINDS } from '../constants/kinds';
import { CONTENT_STATUSES } from '../constants/statuses';
import { emailSchema } from './auth';
import { localeSchema, paginationSchema, slugSchema } from './common';
import { tenantThemeSchema } from './theme';
import { pointInputSchema } from './admin-places';

// City panel: zones, team, audit log, settings and dashboard (docs/03-api.md, "Ciudad").

const ZONE_NAME_MAX = 80;
const zoneNameSchema = z.string().trim().min(1).max(ZONE_NAME_MAX);

/** Zone names are visible text, so both languages are required (CLAUDE.md, rule 3). */
export const createZoneInputSchema = z.strictObject({
  slug: slugSchema,
  position: z.number().int().min(0).max(1_000).default(0),
  names: z.strictObject({ es: zoneNameSchema, en: zoneNameSchema }),
});

export const updateZoneInputSchema = z
  .strictObject({
    slug: slugSchema.optional(),
    position: z.number().int().min(0).max(1_000).optional(),
    names: z
      .strictObject({ es: zoneNameSchema.optional(), en: zoneNameSchema.optional() })
      .optional(),
  })
  .refine((input) => Object.keys(input).length > 0, { message: 'nothing to change' });

export const adminZoneOutputSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  position: z.number().int(),
  names: z.object({ es: z.string().nullable(), en: z.string().nullable() }),
});

/** Roles the panel can give. Business and guide wait for phase 3; superadmin, never (D-054). */
export const TEAM_ROLES = ['admin', 'editor'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export const inviteMemberInputSchema = z.strictObject({
  email: emailSchema,
  role: z.enum(TEAM_ROLES),
});

export const updateMemberInputSchema = z.strictObject({ role: z.enum(TEAM_ROLES) });

export const memberOutputSchema = z.object({
  /** The membership id, used in PATCH and DELETE /members/{id}. */
  id: z.uuid(),
  userId: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: z.enum(['admin', 'editor', 'business', 'guide']),
  /** Has not set a password yet: the invitation is pending. */
  pending: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const auditQuerySchema = paginationSchema.extend({
  entityType: z
    .string()
    .regex(/^[a-z_]+$/)
    .max(40)
    .optional(),
});

export const auditEntryOutputSchema = z.object({
  id: z.uuid(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.uuid().nullable(),
  changes: z.unknown(),
  actor: z.object({ id: z.uuid(), name: z.string(), email: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});

/** The settings a city admin changes: theme, map center, zoom and languages (D-050). */
export const updateSettingsInputSchema = z
  .strictObject({
    theme: tenantThemeSchema.optional(),
    center: pointInputSchema.optional(),
    defaultZoom: z.number().int().min(1).max(20).optional(),
    locales: z
      .array(localeSchema)
      .min(1)
      .max(LOCALES.length)
      .refine((locales) => new Set(locales).size === locales.length, { message: 'repeated' })
      .optional(),
    defaultLocale: localeSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0, { message: 'nothing to change' });

export const settingsOutputSchema = z.object({
  slug: z.string(),
  name: z.string(),
  status: z.enum(['draft', 'active', 'paused']),
  timezone: z.string(),
  theme: tenantThemeSchema,
  center: z.object({ lat: z.number(), lng: z.number() }),
  defaultZoom: z.number().int(),
  locales: z.array(localeSchema),
  defaultLocale: localeSchema,
});

const dashboardItemSchema = z.object({
  id: z.uuid(),
  type: z.enum(['place', 'route']),
  kind: z.enum(PLACE_KINDS).nullable(),
  name: z.string(),
  status: z.enum(CONTENT_STATUSES),
  coverKind: z.enum(MEDIA_KINDS).nullable(),
  updatedAt: z.iso.datetime(),
});

/** What asks for action in the city (D-055). Each group: its total and the 10 newest. */
export const dashboardOutputSchema = z.object({
  drafts: z.object({ total: z.number().int(), items: z.array(dashboardItemSchema) }),
  withoutRealPhoto: z.object({ total: z.number().int(), items: z.array(dashboardItemSchema) }),
});

/** What the panel forms need from the city, in any status (D-058). */
export const panelCatalogsOutputSchema = z.object({
  categories: z.array(z.object({ id: z.uuid(), name: z.string() })),
  zones: z.array(z.object({ id: z.uuid(), name: z.string() })),
  center: z.object({ lat: z.number(), lng: z.number() }),
  zoom: z.number().int(),
});

export type PanelCatalogs = z.infer<typeof panelCatalogsOutputSchema>;
export type CreateZoneInput = z.output<typeof createZoneInputSchema>;
export type UpdateZoneInput = z.output<typeof updateZoneInputSchema>;
export type AdminZone = z.infer<typeof adminZoneOutputSchema>;
export type InviteMemberInput = z.output<typeof inviteMemberInputSchema>;
export type UpdateMemberInput = z.output<typeof updateMemberInputSchema>;
export type Member = z.infer<typeof memberOutputSchema>;
export type AuditQuery = z.output<typeof auditQuerySchema>;
export type AuditEntry = z.infer<typeof auditEntryOutputSchema>;
export type UpdateSettingsInput = z.output<typeof updateSettingsInputSchema>;
export type CitySettings = z.infer<typeof settingsOutputSchema>;
export type Dashboard = z.infer<typeof dashboardOutputSchema>;
export type DashboardItem = z.infer<typeof dashboardItemSchema>;
