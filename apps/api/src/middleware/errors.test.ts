import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDeps, createTestDeps, type RunningServer, startServer } from '../../tests/helpers';
import { type AppDeps, createApp } from '../app';
import { AppError } from '../lib/errors';
import { createLogger } from '../lib/logger';
import { errorHandler, notFoundHandler } from './errors';

// Criterion: no error response exposes stack traces or SQL.
const LEAK = /stack|at \w+ \(|SELECT|INSERT|relation|postgres|\.ts:\d+/i;

describe('error handler', () => {
  let server: RunningServer;

  beforeAll(async () => {
    const app = express();
    app.get('/boom', () => {
      throw new Error('relation "users" does not exist: SELECT * FROM users WHERE id = $1');
    });
    app.get('/async-boom', async () => {
      await Promise.resolve();
      throw new TypeError('Cannot read properties of undefined');
    });
    app.get('/conflict', () => {
      throw new AppError('conflict', 'El slug ya existe', [{ path: 'slug', code: 'taken' }]);
    });
    app.use(notFoundHandler);
    app.use(errorHandler(createLogger({ level: 'silent' })));
    server = await startServer(app);
  });

  afterAll(async () => {
    await server.close();
  });

  it.each(['/boom', '/async-boom'])('answers %s with a generic 500', async (path) => {
    const res = await fetch(server.url(path));
    const body = await res.text();

    expect(res.status).toBe(500);
    expect(JSON.parse(body)).toEqual({
      error: { code: 'internal_error', message: 'Ocurrió un error inesperado', details: [] },
    });
    expect(body).not.toMatch(LEAK);
  });

  it('keeps the code, message and details of an AppError', async () => {
    const res = await fetch(server.url('/conflict'));

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: {
        code: 'conflict',
        message: 'El slug ya existe',
        details: [{ path: 'slug', code: 'taken' }],
      },
    });
  });
});

describe('error responses through the app', () => {
  let deps: AppDeps;
  let server: RunningServer;

  beforeAll(async () => {
    deps = createTestDeps();
    server = await startServer(createApp(deps));
  });

  afterAll(async () => {
    await server.close();
    await closeDeps(deps);
  });

  it('answers an unknown route with not_found', async () => {
    const res = await fetch(server.url('/v1/nothing-here'));

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: 'not_found', message: 'No encontrado', details: [] },
    });
  });

  it('answers malformed JSON with validation_failed and no parser internals', async () => {
    const res = await fetch(server.url('/v1/nothing-here'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"broken": ',
    });
    const body = await res.text();

    expect(res.status).toBe(400);
    expect(JSON.parse(body)).toMatchObject({ error: { code: 'validation_failed' } });
    expect(body).not.toMatch(LEAK);
    expect(body).not.toMatch(/Unexpected|position/);
  });

  it('answers a body over 16 KB with payload_too_large', async () => {
    const res = await fetch(server.url('/v1/nothing-here'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(17 * 1024) }),
    });

    expect(res.status).toBe(413);
    expect(await res.json()).toMatchObject({ error: { code: 'payload_too_large' } });
  });
});
