import { z } from 'zod';
import { MEMBERSHIP_ROLES } from '../constants/roles';
import { localeSchema } from './common';

// Password rules from D-029.
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Argon2id with the OWASP parameters (D-029). Shared by the API and the dev seed. */
export const ARGON2_OPTIONS = {
  // Argon2id in @node-rs/argon2's Algorithm enum, written as a number for isolatedModules.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((email) => email.toLowerCase());

export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

/** One-use tokens are 32 random bytes in base64url. */
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

// Strict: fields such as isSuperadmin or role are rejected, not ignored (control 8).
export const loginInputSchema = z.strictObject({
  email: emailSchema,
  // Existing passwords are only checked against their hash, so no minimum here.
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
});

/** The token the Turnstile widget hands the form (D-081). Checked by the API, never trusted. */
export const captchaTokenSchema = z.string().min(1).max(2048);

/** A person's name, as shown in the account and in emails. */
export const nameSchema = z.string().trim().min(1).max(100);

/** Creates a public account (D-078). Strict: role or isSuperadmin are rejected (control 8). */
export const registerInputSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  name: nameSchema,
  locale: localeSchema,
  captchaToken: captchaTokenSchema,
});

export const forgotPasswordInputSchema = z.strictObject({
  email: emailSchema,
  locale: localeSchema.optional(),
  captchaToken: captchaTokenSchema,
});

/**
 * Where the visitor goes back to after signing in: a page of the web in one of its languages,
 * never another site (D-078).
 */
export const nextPathSchema = z
  .string()
  .max(300)
  .regex(/^\/(es|en)(\/[A-Za-z0-9-]+)*\/?$/);

/** `GET /v1/auth/google` */
export const googleStartQuerySchema = z.object({
  locale: localeSchema.optional(),
  next: nextPathSchema.optional().catch(undefined),
});

/** `GET /v1/auth/google/callback`: what Google sends back, success or not. */
export const googleCallbackQuerySchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(200).optional(),
  error: z.string().max(200).optional(),
});

/** `PATCH /v1/me`: name and language, nothing else (control 8). */
export const updateMeInputSchema = z
  .strictObject({ name: nameSchema.optional(), locale: localeSchema.optional() })
  .refine((input) => input.name !== undefined || input.locale !== undefined, {
    message: 'nothing to change',
  });

export const resetPasswordInputSchema = z.strictObject({
  token: tokenSchema,
  password: passwordSchema,
});

export const verifyEmailInputSchema = z.strictObject({ token: tokenSchema });

/** Accepts an invitation to a city team: sets name and password (D-054). */
export const acceptInviteInputSchema = z.strictObject({
  token: tokenSchema,
  name: nameSchema,
  password: passwordSchema,
});

/** Where the session stands on two-factor (D-037). */
export const MFA_STATUSES = [
  'not_required',
  'setup_required',
  'verify_required',
  'verified',
] as const;
export type MfaStatus = (typeof MFA_STATUSES)[number];

/** Six digits from the authenticator app. */
export const verifyMfaInputSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });

export const mfaSetupOutputSchema = z.object({
  otpauthUri: z.string().startsWith('otpauth://totp/'),
  secret: z.string(),
});

export const meOutputSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  locale: localeSchema,
  isSuperadmin: z.boolean(),
  emailVerified: z.boolean(),
  mfa: z.enum(MFA_STATUSES),
  cities: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      role: z.enum(MEMBERSHIP_ROLES),
    }),
  ),
});

export type LoginInput = z.output<typeof loginInputSchema>;
export type RegisterInput = z.output<typeof registerInputSchema>;
export type UpdateMeInput = z.output<typeof updateMeInputSchema>;
export type MfaSetup = z.infer<typeof mfaSetupOutputSchema>;
export type Me = z.infer<typeof meOutputSchema>;
