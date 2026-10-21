import { z } from 'zod';

const originList = z
  .string()
  .min(1)
  .transform((value) => value.split(',').map((origin) => origin.trim()))
  .pipe(z.array(z.url()).min(1));

// Every value is required: a missing variable stops the process, it never falls back (D-016).
const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  API_PORT: z.coerce.number().int().min(1).max(65535),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  CORS_ORIGINS: originList,
  // Number of proxies in front of the API, so req.ip is the visitor and not the proxy.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5),
  SESSION_COOKIE_NAME: z.string().regex(/^[a-z_]+$/),
  // Empty means a host-only cookie, as on localhost.
  SESSION_COOKIE_DOMAIN: z.string().optional(),
  CSRF_SECRET: z.string().min(32),
});

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  redisUrl: string;
  corsOrigins: string[];
  trustProxy: number;
  cookies: {
    session: string;
    csrf: string;
    domain: string | undefined;
  };
  csrfSecret: string;
}

/** Reads the environment once at startup. Errors name the variables, never their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid or missing environment variables: ${names.join(', ')}`);
  }
  const vars = result.data;
  return {
    env: vars.NODE_ENV,
    port: vars.API_PORT,
    databaseUrl: vars.DATABASE_URL,
    redisUrl: vars.REDIS_URL,
    corsOrigins: vars.CORS_ORIGINS.map((origin) => new URL(origin).origin),
    trustProxy: vars.TRUST_PROXY,
    cookies: {
      session: vars.SESSION_COOKIE_NAME,
      csrf: `${vars.SESSION_COOKIE_NAME}_csrf`,
      domain: vars.SESSION_COOKIE_DOMAIN || undefined,
    },
    csrfSecret: vars.CSRF_SECRET,
  };
}
