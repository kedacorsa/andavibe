import type { z } from 'zod';
import { AppError } from './errors';

/** Opaque keyset cursor: the sort values of the last item, as base64url JSON. */
export function encodeCursor(values: unknown): string {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

export function invalidCursor(): AppError {
  return new AppError('validation_failed', undefined, [
    { path: 'query.cursor', code: 'invalid_cursor' },
  ]);
}

/** Decodes and validates a cursor; anything malformed is a 400, never a database error. */
export function decodeCursor<S extends z.ZodType>(
  cursor: string | undefined,
  schema: S,
): z.output<S> | undefined {
  if (cursor === undefined) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    raw = undefined;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw invalidCursor();
  return parsed.data;
}

/**
 * Splits a page fetched with limit + 1 rows into the items to return and the cursor of
 * the next page, built from the last returned item.
 */
export function paginate<T>(
  rows: T[],
  limit: number,
  cursorOf: (last: T) => unknown,
): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor =
    rows.length > limit && last !== undefined ? encodeCursor(cursorOf(last)) : null;
  return { items, nextCursor };
}
