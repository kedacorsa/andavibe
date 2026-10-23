import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import type { Logger } from '../lib/logger';
import { uniqueViolationOf } from '../lib/pg-errors';

/** Unknown routes answer like any missing resource. */
export const notFoundHandler: RequestHandler = () => {
  throw new AppError('not_found');
};

interface BodyParserError {
  type?: string;
}

function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;
  const type = (error as BodyParserError | null)?.type;
  if (type === 'entity.too.large') return new AppError('payload_too_large');
  if (type === 'entity.parse.failed') {
    return new AppError('validation_failed', 'El cuerpo no es JSON válido');
  }
  if (type === 'encoding.unsupported' || type === 'charset.unsupported') {
    return new AppError('validation_failed', 'Codificación no soportada');
  }
  // A unique constraint no module handled: the resource exists, never a 500. The
  // constraint name stays in the server; the client only gets the code.
  if (uniqueViolationOf(error)) return new AppError('conflict');
  return null;
}

/**
 * The single place that turns errors into responses. Unexpected errors are logged in full
 * and answered with a generic body: no message, stack or SQL ever reaches the client.
 */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const known = toAppError(error);
    if (known) {
      if (known.retryAfterSeconds !== undefined) {
        res.setHeader('Retry-After', String(known.retryAfterSeconds));
      }
      res.status(known.status).json(known.toBody());
      return;
    }
    (res.locals.log ?? logger).error(
      { err: error, method: req.method, path: req.path },
      'unhandled error',
    );
    const internal = new AppError('internal_error');
    res.status(internal.status).json(internal.toBody());
  };
}
