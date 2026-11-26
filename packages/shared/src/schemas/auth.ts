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

export const forgotPasswordInputSchema = z.strictObject({
  email: emailSchema,
  locale: localeSchema.optional(),
});

export const resetPasswordInputSchema = z.strictObject({
  token: tokenSchema,
  password: passwordSchema,
});

export const verifyEmailInputSchema = z.strictObject({ token: tokenSchema });

/** Accepts an invitation to a city team: sets name and password (D-054). */
export const acceptInviteInputSchema = z.strictObject({
  token: tokenSchema,
  name: z.string().trim().min(1).max(100),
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
export type MfaSetup = z.infer<typeof mfaSetupOutputSchema>;
export type Me = z.infer<typeof meOutputSchema>;
