import { paginationSchema, slugSchema } from '@andavibe/shared';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { type RunningServer, startServer } from '../../tests/helpers';
import { createLogger } from '../lib/logger';
import { errorHandler } from './errors';
import { inputOf, validate } from './validate';

const paramsSchema = z.object({ slug: slugSchema });
const bodySchema = z.strictObject({ name: z.string().min(1), password: z.string().min(10) });

let server: RunningServer;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.get(
    '/items/:slug',
    validate({ params: paramsSchema, query: paginationSchema }),
    (_req, res) => {
      res.json({
        data: {
          params: inputOf<typeof paramsSchema>(res, 'params'),
          query: inputOf<typeof paginationSchema>(res, 'query'),
        },
      });
    },
  );
  app.post('/items', validate({ body: bodySchema }), (_req, res) => {
    res.json({ data: inputOf<typeof bodySchema>(res, 'body') });
  });
  app.use(errorHandler(createLogger({ level: 'silent' })));
  server = await startServer(app);
});

afterAll(async () => {
  await server.close();
});

function post(body: unknown) {
  return fetch(server.url('/items'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('validate middleware', () => {
  it('passes parsed and coerced values to the handler', async () => {
    const res = await fetch(server.url('/items/cristo-rey?limit=1000&cursor=abc&utm=x'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { params: { slug: 'cristo-rey' }, query: { limit: 50, cursor: 'abc' } },
    });
  });

  it('answers 400 validation_failed naming every failing field', async () => {
    const res = await fetch(server.url('/items/Not_A_Slug?limit=0'));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: 'validation_failed',
        message: 'Datos inválidos',
        details: [
          { path: 'params.slug', code: 'invalid_format' },
          { path: 'query.limit', code: 'too_small' },
        ],
      },
    });
  });

  it('rejects fields outside the input schema, such as isSuperadmin (control 8)', async () => {
    const res = await post({ name: 'Ana', password: 'long-enough-1', isSuperadmin: true });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: 'validation_failed', details: [{ path: 'body', code: 'unrecognized_keys' }] },
    });
  });

  it('never echoes the submitted values', async () => {
    const res = await post({ name: '', password: 'short-pass' });
    const text = await res.text();

    expect(res.status).toBe(400);
    expect(text).not.toContain('short-pass');
  });

  it('treats a missing body as an empty object', async () => {
    const res = await fetch(server.url('/items'), { method: 'POST' });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'validation_failed' } });
  });
});
