import express from 'express';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { startServer } from '../../tests/helpers';
import { pathOf, requestLog } from './request-log';

describe('requestLog (D-059)', () => {
  it('logs the whole path, also inside a mounted router, and never the query', async () => {
    const lines: { path?: string }[] = [];
    const logger = pino(
      {},
      { write: (line: string) => lines.push(JSON.parse(line) as { path?: string }) },
    );
    const app = express();
    app.use(requestLog(logger));
    const inner = express.Router();
    inner.get('/places/:id', (_req, res) => {
      res.status(204).end();
    });
    app.use('/v1/:city/admin', inner);
    const server = await startServer(app);
    try {
      await fetch(server.url('/v1/cali/admin/places/123?token=secret'));
    } finally {
      await server.close();
    }

    expect(lines.find((line) => line.path)?.path).toBe('/v1/cali/admin/places/123');
    expect(JSON.stringify(lines)).not.toContain('secret');
    expect(pathOf('/v1/auth/csrf?x=1')).toBe('/v1/auth/csrf');
  });
});
