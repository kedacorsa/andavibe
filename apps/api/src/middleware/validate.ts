import type { RequestHandler, Response } from 'express';
import type { z } from 'zod';
import { AppError, type ErrorDetail } from '../lib/errors';

type Part = 'params' | 'query' | 'body';
type Schemas = Partial<Record<Part, z.ZodType>>;

/**
 * Validates params, query and body with Zod schemas from packages/shared (control 14).
 * The parsed values go to res.locals.input; handlers never read req.query or req.body.
 * Details name the field and the rule, never the value that was sent.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, res, next) => {
    const details: ErrorDetail[] = [];
    const parsed: Partial<Record<Part, unknown>> = {};
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        parsed[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ path: [part, ...issue.path].join('.'), code: issue.code });
        }
      }
    }
    if (details.length > 0) throw new AppError('validation_failed', undefined, details);
    res.locals.input = parsed;
    next();
  };
}

/** Typed access to what validate() parsed: `inputOf<typeof schema>(res, 'query')`. */
export function inputOf<S extends z.ZodType>(res: Response, part: Part): z.output<S> {
  return res.locals.input?.[part] as z.output<S>;
}
