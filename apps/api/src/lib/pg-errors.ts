/** SQLSTATE for a unique constraint violation. */
export const UNIQUE_VIOLATION = '23505';

/** SQLSTATE the tenant write functions raise for a bad input (D-050). */
export const INVALID_PARAMETER = '22023';
/** SQLSTATE for a CHECK constraint violation. */
export const CHECK_VIOLATION = '23514';
/** SQLSTATE the tenant write functions raise for a city that does not exist. */
export const NO_DATA_FOUND = 'P0002';

interface PgError {
  code?: string;
  constraint?: string;
  message?: string;
  detail?: string;
}

/**
 * The PostgreSQL error behind an error, if any. Drizzle wraps driver errors and keeps the
 * original in `cause`.
 */
function pgErrorOf(error: unknown): PgError | null {
  for (let current = error, depth = 0; current && depth < 3; depth += 1) {
    const candidate = current as PgError & { cause?: unknown };
    if (typeof candidate.code === 'string') return candidate;
    current = candidate.cause;
  }
  return null;
}

/** The constraint a unique violation broke, or null if the error is something else. */
export function uniqueViolationOf(error: unknown): { constraint: string | undefined } | null {
  const pg = pgErrorOf(error);
  return pg?.code === UNIQUE_VIOLATION ? { constraint: pg.constraint } : null;
}

/** The PostgreSQL SQLSTATE behind an error, or null if it did not come from PostgreSQL. */
export function pgCodeOf(error: unknown): string | null {
  return pgErrorOf(error)?.code ?? null;
}

/**
 * A bad input refused by a tenant write function: the field is the MESSAGE and the reason
 * the DETAIL (migration 0009). Null if the error is something else.
 */
export function invalidParameterOf(error: unknown): { field: string; reason: string } | null {
  const pg = pgErrorOf(error);
  if (pg?.code !== INVALID_PARAMETER) return null;
  return { field: pg.message ?? 'unknown', reason: pg.detail ?? 'invalid' };
}
