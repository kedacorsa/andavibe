import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Logger } from '../lib/logger';

/** The path the client asked for, without the query string, which may carry data. */
export function pathOf(url: string): string {
  return url.split('?')[0] ?? '/';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Gives every request an id and logs one JSON line when it ends: method, path without the
 * query string, status, duration and city. No headers, cookies or bodies (docs/06-convenciones.md).
 */
export function requestLog(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get('x-request-id');
    const requestId = incoming && UUID.test(incoming) ? incoming : randomUUID();
    const started = process.hrtime.bigint();

    const log = logger.child({ requestId });
    res.locals.requestId = requestId;
    res.locals.log = log;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
      log.info(
        {
          method: req.method,
          // The whole path: inside a mounted router, req.path is only what is left of it.
          path: pathOf(req.originalUrl),
          status: res.statusCode,
          durationMs: Math.round(durationMs),
          city: res.locals.tenant?.slug,
        },
        'request',
      );
    });
    next();
  };
}
