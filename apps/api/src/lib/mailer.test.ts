import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createLogger } from './logger';
import { createFileMailer, createResendMailer, MemoryMailer, sendInBackground } from './mailer';

const MESSAGE = { to: 'ana@example.com', subject: 'Hola', text: 'Cuerpo con token abc' };

describe('Resend mailer', () => {
  it('posts the message to Resend with the API key, without an SDK', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchFn = ((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response('{"id":"1"}', { status: 200 }));
    }) as typeof fetch;
    const mailer = createResendMailer({
      apiKey: 'fake-api-key-for-tests',
      from: 'AndaVibe <a@b.co>',
      fetchFn,
    });

    await mailer.send(MESSAGE);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.resend.com/emails');
    expect(calls[0]?.init.headers).toMatchObject({
      authorization: 'Bearer fake-api-key-for-tests',
    });
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({
      from: 'AndaVibe <a@b.co>',
      to: ['ana@example.com'],
      subject: 'Hola',
      text: 'Cuerpo con token abc',
    });
  });

  it('sends the HTML part too, when the message has one (D-059)', async () => {
    const bodies: unknown[] = [];
    const fetchFn = ((_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return Promise.resolve(new Response('{"id":"1"}', { status: 200 }));
    }) as typeof fetch;
    const mailer = createResendMailer({
      apiKey: 'fake-api-key-for-tests',
      from: 'a@b.co',
      fetchFn,
    });

    await mailer.send({ ...MESSAGE, html: '<p>Hola</p>' });

    expect(bodies[0]).toMatchObject({ text: MESSAGE.text, html: '<p>Hola</p>' });
  });

  it('fails with only the status when Resend refuses', async () => {
    const fetchFn = (() =>
      Promise.resolve(new Response('{"to":"ana@example.com"}', { status: 422 }))) as typeof fetch;
    const mailer = createResendMailer({ apiKey: 'k', from: 'f', fetchFn });

    await expect(mailer.send(MESSAGE)).rejects.toThrow(/^Resend answered 422$/);
  });

  it('gives up after the time limit', async () => {
    const fetchFn = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new Error('aborted'));
        });
      })) as typeof fetch;
    const mailer = createResendMailer({ apiKey: 'k', from: 'f', fetchFn, timeoutMs: 20 });

    await expect(mailer.send(MESSAGE)).rejects.toThrow();
  });
});

describe('file mailer', () => {
  it('writes one JSON file per message', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'andavibe-mail-'));
    try {
      await createFileMailer(pathToFileURL(`${dir}/`), 'AndaVibe <a@b.co>').send(MESSAGE);
      const files = await readdir(dir);

      expect(files).toHaveLength(1);
      expect(JSON.parse(await readFile(join(dir, files[0] ?? ''), 'utf8'))).toEqual({
        from: 'AndaVibe <a@b.co>',
        ...MESSAGE,
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('sendInBackground', () => {
  it('logs a failure without the recipient or the content', async () => {
    const lines: string[] = [];
    const logger = createLogger();
    const spy = Object.assign(logger, {
      error: (obj: unknown, msg: string) => {
        lines.push(JSON.stringify({ obj, msg }));
      },
    });
    const failing = { send: () => Promise.reject(new Error('Resend answered 500')) };

    sendInBackground(failing, spy, MESSAGE);
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(lines.join()).toContain('Resend answered 500');
    expect(lines.join()).not.toMatch(/ana@example\.com|token abc/);
  });

  it('delivers through the given mailer', async () => {
    const memory = new MemoryMailer();

    sendInBackground(memory, createLogger({ level: 'silent' }), MESSAGE);
    await Promise.resolve();

    expect(memory.messages).toEqual([MESSAGE]);
  });
});
