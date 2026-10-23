/** SQLSTATE for a unique constraint violation. */
export const UNIQUE_VIOLATION = '23505';

interface PgError {
  code?: string;
  constraint?: string;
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
