import { parseSecretKey } from '@andavibe/shared/secret-box';
import { z } from 'zod';
import { MIN_WEB_SECRET_LENGTH } from '@andavibe/shared/web-signature';

const originList = z
  .string()
  .min(1)
  .transform((value) => value.split(',').map((origin) => origin.trim()))
  .pipe(z.array(z.url()).min(1));

function isSecretKey(value: string): boolean {
  try {
    parseSecretKey(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Cloudflare's published Turnstile test secrets: they always pass, always fail or report a used
 * token. Fine for local work, never for production (D-081).
 */
export const TURNSTILE_TEST_SECRETS = [
  '1x0000000000000000000000000000000AA',
  '2x0000000000000000000000000000000AA',
  '3x0000000000000000000000000000000AA',
] as const;

// Every value is required: a missing variable stops the process, it never falls back (D-016).
const configSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    API_PORT: z.coerce.number().int().min(1).max(65535),
    DATABASE_URL: z.url(),
    // Connections per instance; below the server maximum divided by instances (docs/08-escalabilidad.md).
    DB_POOL_MAX: z.coerce.number().int().min(1).max(100),
    REDIS_URL: z.url(),
    CORS_ORIGINS: originList,
    // Number of proxies in front of the API, so req.ip is the visitor and not the proxy.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5),
    SESSION_COOKIE_NAME: z.string().regex(/^[a-z_]+$/),
    // Empty means a host-only cookie, as on localhost.
    SESSION_COOKIE_DOMAIN: z.string().optional(),
    CSRF_SECRET: z.string().min(32),
    // Encrypts two-factor secrets in the database: 32 bytes in base64 (D-037).
    TOTP_ENCRYPTION_KEY: z.string().refine(isSecretKey),
    // Where links in emails point to (D-027).
    WEB_URL: z.url(),
    // Public address of the API itself, for the Google sign-in return address (D-078).
    API_URL: z.url(),
    // Where invitation links to the panel point to (D-054).
    ADMIN_URL: z.url(),
    MAIL_TRANSPORT: z.enum(['resend', 'file', 'memory']),
    MAIL_FROM: z.string().min(3).max(200),
    RESEND_API_KEY: z.string().optional(),
    // cloudinary signs real uploads; memory is for tests and local work without an account (D-038).
    MEDIA_TRANSPORT: z.enum(['cloudinary', 'memory']),
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
    // Checks the captcha of sign-up and recovery (D-081).
    TURNSTILE_SECRET_KEY: z.string().min(1),
    // Sign-in with Google (D-078). Empty in local work without a client: the flow answers 404.
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    // Shared with apps/web to expire its page cache on publish (D-071). Empty: no call.
    REVALIDATE_SECRET: z.union([z.literal(''), z.string().min(32)]).optional(),
    // Shared with apps/web: its signed reads skip the per-IP public limit (D-074). Empty: none do.
    WEB_SIGNING_SECRET: z.union([z.literal(''), z.string().min(MIN_WEB_SECRET_LENGTH)]).optional(),
  })
  .superRefine((vars, ctx) => {
    // Production only sends through Resend; files and memory are for development and tests.
    if (vars.NODE_ENV === 'production' && vars.MAIL_TRANSPORT !== 'resend') {
      ctx.addIssue({ code: 'custom', path: ['MAIL_TRANSPORT'], message: 'resend required' });
    }
    if (vars.MAIL_TRANSPORT === 'resend' && !vars.RESEND_API_KEY) {
      ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'required' });
    }
    if (vars.NODE_ENV === 'production' && !vars.REVALIDATE_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['REVALIDATE_SECRET'], message: 'required' });
    }
    if (vars.NODE_ENV === 'production' && !vars.WEB_SIGNING_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['WEB_SIGNING_SECRET'], message: 'required' });
    }
    if (
      vars.NODE_ENV === 'production' &&
      (TURNSTILE_TEST_SECRETS as readonly string[]).includes(vars.TURNSTILE_SECRET_KEY)
    ) {
      ctx.addIssue({ code: 'custom', path: ['TURNSTILE_SECRET_KEY'], message: 'test key' });
    }
    if (vars.NODE_ENV === 'production') {
      for (const name of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] as const) {
        if (!vars[name]) ctx.addIssue({ code: 'custom', path: [name], message: 'required' });
      }
    }
    if (Boolean(vars.GOOGLE_CLIENT_ID) !== Boolean(vars.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['GOOGLE_CLIENT_SECRET'], message: 'both or none' });
    }
    if (vars.NODE_ENV === 'production' && vars.MEDIA_TRANSPORT !== 'cloudinary') {
      ctx.addIssue({ code: 'custom', path: ['MEDIA_TRANSPORT'], message: 'cloudinary required' });
    }
    if (vars.MEDIA_TRANSPORT === 'cloudinary') {
      for (const name of [
        'CLOUDINARY_CLOUD_NAME',
        'CLOUDINARY_API_KEY',
        'CLOUDINARY_API_SECRET',
      ] as const) {
        if (!vars[name]) ctx.addIssue({ code: 'custom', path: [name], message: 'required' });
      }
    }
  });

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  dbPoolMax: number;
  redisUrl: string;
  corsOrigins: string[];
  trustProxy: number;
  cookies: {
    session: string;
    csrf: string;
    domain: string | undefined;
  };
  csrfSecret: string;
  totpKey: Buffer;
  webUrl: string;
  apiUrl: string;
  adminUrl: string;
  captchaSecret: string;
  google: { clientId: string; clientSecret: string } | undefined;
  revalidateSecret: string | undefined;
  webSigningSecret: string | undefined;
  mail: {
    transport: 'resend' | 'file' | 'memory';
    from: string;
    resendApiKey: string | undefined;
  };
  media:
    | { transport: 'cloudinary'; cloudName: string; apiKey: string; apiSecret: string }
    | { transport: 'memory' };
}

/** Reads the environment once at startup. Errors name the variables, never their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Variables de entorno inválidas o faltantes: ${names.join(', ')}`);
  }
  const vars = result.data;
  return {
    env: vars.NODE_ENV,
    port: vars.API_PORT,
    databaseUrl: vars.DATABASE_URL,
    dbPoolMax: vars.DB_POOL_MAX,
    redisUrl: vars.REDIS_URL,
    corsOrigins: vars.CORS_ORIGINS.map((origin) => new URL(origin).origin),
    trustProxy: vars.TRUST_PROXY,
    cookies: {
      session: vars.SESSION_COOKIE_NAME,
      csrf: `${vars.SESSION_COOKIE_NAME}_csrf`,
      domain: vars.SESSION_COOKIE_DOMAIN || undefined,
    },
    csrfSecret: vars.CSRF_SECRET,
    totpKey: parseSecretKey(vars.TOTP_ENCRYPTION_KEY),
    webUrl: new URL(vars.WEB_URL).origin,
    apiUrl: new URL(vars.API_URL).origin,
    adminUrl: new URL(vars.ADMIN_URL).origin,
    captchaSecret: vars.TURNSTILE_SECRET_KEY,
    google:
      vars.GOOGLE_CLIENT_ID && vars.GOOGLE_CLIENT_SECRET
        ? { clientId: vars.GOOGLE_CLIENT_ID, clientSecret: vars.GOOGLE_CLIENT_SECRET }
        : undefined,
    revalidateSecret: vars.REVALIDATE_SECRET || undefined,
    webSigningSecret: vars.WEB_SIGNING_SECRET || undefined,
    mail: {
      transport: vars.MAIL_TRANSPORT,
      from: vars.MAIL_FROM,
      resendApiKey: vars.RESEND_API_KEY || undefined,
    },
    media:
      vars.MEDIA_TRANSPORT === 'cloudinary'
        ? {
            transport: 'cloudinary',
            cloudName: vars.CLOUDINARY_CLOUD_NAME ?? '',
            apiKey: vars.CLOUDINARY_API_KEY ?? '',
            apiSecret: vars.CLOUDINARY_API_SECRET ?? '',
          }
        : { transport: 'memory' },
  };
}
