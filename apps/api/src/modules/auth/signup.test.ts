import { type DbClient, oauthAccounts, sessions, users } from '@andavibe/db';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMigrator, createUser, removeUser } from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  DEFAULT_RATE_LIMITS,
  GENEROUS_LIMITS,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  WEB_ORIGIN,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { MemoryCaptcha } from '../../lib/captcha';
import { MemoryGoogle } from '../../lib/google';
import { MemoryMailer } from '../../lib/mailer';
import { hashToken, PUBLIC_SESSION_SECONDS } from '../../lib/sessions';

// Task 3 and 12 of sprint 5: sign-up with captcha, verification emails and Google (D-078).

const PASSWORD = 'a-good-test-password';
const VALID = MemoryCaptcha.VALID;
const EMAILS = {
  new: 'signup-new@andavibe.test',
  taken: 'signup-taken@andavibe.test',
  resend: 'signup-resend@andavibe.test',
  googleNew: 'signup-google-new@andavibe.test',
  googleExisting: 'signup-google-existing@andavibe.test',
  googleUnverified: 'signup-google-unverified@andavibe.test',
} as const;

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
const mailer = new MemoryMailer();
const google = new MemoryGoogle();

beforeAll(async () => {
  // The real cap on verification emails; every other limit stays out of the way.
  deps = createTestDeps({
    mailer,
    google,
    rateLimits: {
      ...GENEROUS_LIMITS,
      verifyEmailsByAccount: DEFAULT_RATE_LIMITS.verifyEmailsByAccount,
    },
  });
  migrator = createMigrator();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await createUser(migrator, { email: EMAILS.taken, password: PASSWORD });
  await createUser(migrator, { email: EMAILS.googleExisting, password: PASSWORD });
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

beforeEach(async () => {
  await resetRedis(deps);
  mailer.messages.length = 0;
});

afterAll(async () => {
  await server.close();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await migrator.close();
  await closeDeps(deps);
});

function post(path: string, body: unknown, cookies: string[] = []) {
  return fetch(server.url(path), {
    method: 'POST',
    headers: writeHeaders(csrf, cookies),
    body: JSON.stringify(body),
  });
}

function cookieOf(res: Response, name: string): string | null {
  for (const header of res.headers.getSetCookie()) {
    const pair = header.split(';')[0] ?? '';
    if (pair.startsWith(`${name}=`) && pair.length > name.length + 1) return pair;
  }
  return null;
}

function signup(email: string, extra: Record<string, unknown> = {}) {
  return post('/v1/auth/register', {
    email,
    password: PASSWORD,
    name: 'Ana',
    locale: 'es',
    captchaToken: VALID,
    ...extra,
  });
}

const mailsTo = (email: string) => mailer.messages.filter((m) => m.to === email);
const tokenIn = (text = '') => /token=([A-Za-z0-9_-]{43})/.exec(text)?.[1] ?? '';

describe('POST /v1/auth/register', () => {
  it('creates the account, signs it in for 30 days and mails a verification link', async () => {
    const res = await signup(EMAILS.new);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      data: {
        email: EMAILS.new,
        name: 'Ana',
        locale: 'es',
        emailVerified: false,
        mfa: 'not_required',
        cities: [],
      },
    });
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('av_session='));
    expect(cookie).toMatch(new RegExp(`Max-Age=${String(PUBLIC_SESSION_SECONDS)}`));
    expect(cookie).toMatch(/HttpOnly/);

    await expect.poll(() => mailsTo(EMAILS.new).length).toBe(1);
    const mail = mailsTo(EMAILS.new)[0];
    expect(mail?.subject).toBe('Confirma tu correo en AndaVibe');
    expect(mail?.text).toContain(`${WEB_ORIGIN}/es/verificar?token=`);

    const session = cookieOf(res, 'av_session') ?? '';
    const verified = await post('/v1/auth/email/verify', { token: tokenIn(mail?.text) });
    expect(verified.status).toBe(204);
    const me = await fetch(server.url('/v1/me'), { headers: { cookie: session } });
    expect(await me.json()).toMatchObject({ data: { emailVerified: true } });
  });

  it('rejects a sign-up without a valid captcha (control 12)', async () => {
    const refused = await signup('signup-captcha@andavibe.test', { captchaToken: 'forged' });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({
      error: { details: [{ path: 'body.captchaToken', code: 'invalid_captcha' }] },
    });
    const missing = await post('/v1/auth/register', {
      email: 'signup-captcha@andavibe.test',
      password: PASSWORD,
      name: 'Ana',
      locale: 'es',
    });
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({
      error: { details: [{ path: 'body.captchaToken' }] },
    });
    const rows = await migrator.db
      .select()
      .from(users)
      .where(eq(users.email, 'signup-captcha@andavibe.test'));
    expect(rows).toHaveLength(0);
  });

  it('answers 409 email_taken for an email that already has an account', async () => {
    const res = await signup(EMAILS.taken);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: 'conflict', details: [{ path: 'body.email', code: 'email_taken' }] },
    });
  });

  it('rejects role fields (control 8)', async () => {
    const res = await signup('signup-role@andavibe.test', { isSuperadmin: true });
    expect(res.status).toBe(400);
  });

  it('answers 429 to the sixth sign-up in an hour from one IP', async () => {
    const limited = createTestDeps({ rateLimits: DEFAULT_RATE_LIMITS });
    const limitedServer = await startServer(createApp(limited));
    const pair = await getCsrf(limitedServer);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const res = await fetch(limitedServer.url('/v1/auth/register'), {
        method: 'POST',
        headers: writeHeaders(pair),
        body: JSON.stringify({
          email: 'x',
          password: 'y',
          name: 'z',
          locale: 'es',
          captchaToken: VALID,
        }),
      });
      statuses.push(res.status);
    }
    await limitedServer.close();
    await closeDeps(limited);
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
  });
});

describe('POST /v1/auth/email/resend', () => {
  it('needs a session', async () => {
    expect((await post('/v1/auth/email/resend', {})).status).toBe(401);
  });

  it('mails a new link, at most 3 verification emails an hour counting the sign-up one', async () => {
    const res = await signup(EMAILS.resend);
    const session = cookieOf(res, 'av_session') ?? '';
    await expect.poll(() => mailsTo(EMAILS.resend).length).toBe(1);

    for (let i = 0; i < 3; i += 1) {
      const again = await post('/v1/auth/email/resend', {}, [session]);
      expect(again.status).toBe(202);
      expect(await again.json()).toEqual({ data: { sent: true } });
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(mailsTo(EMAILS.resend)).toHaveLength(3);

    // Only the latest link works.
    const latest = tokenIn(mailsTo(EMAILS.resend).at(-1)?.text);
    const first = tokenIn(mailsTo(EMAILS.resend)[0]?.text);
    expect((await post('/v1/auth/email/verify', { token: first })).status).toBe(400);
    expect((await post('/v1/auth/email/verify', { token: latest })).status).toBe(204);

    const done = await post('/v1/auth/email/resend', {}, [session]);
    expect(done.status).toBe(409);
  });
});

describe('POST /v1/auth/password/forgot with captcha', () => {
  it('rejects a request without a valid captcha before doing anything', async () => {
    const res = await post('/v1/auth/password/forgot', {
      email: EMAILS.taken,
      captchaToken: 'forged',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { details: [{ path: 'body.captchaToken', code: 'invalid_captcha' }] },
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mailsTo(EMAILS.taken)).toHaveLength(0);
  });
});

describe('sign-in with Google', () => {
  async function start(query = '?locale=en&next=/en/cali/saved') {
    const res = await fetch(server.url(`/v1/auth/google${query}`), { redirect: 'manual' });
    const state = google.lastAuthorize?.state ?? '';
    return { res, state, cookie: cookieOf(res, 'av_session_oauth') ?? '' };
  }

  function callback(params: Record<string, string>, cookie: string) {
    return fetch(server.url(`/v1/auth/google/callback?${new URLSearchParams(params).toString()}`), {
      redirect: 'manual',
      headers: { cookie },
    });
  }

  function profile(code: string, email: string, emailVerified = true) {
    google.profiles.set(code, {
      subject: `sub-${email}`,
      email,
      emailVerified,
      name: 'Google Ana',
    });
  }

  it('sends the visitor to Google with a state cookie and PKCE', async () => {
    const { res, state, cookie } = await start();
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toContain('accounts.google.test');
    expect(cookie).toBe(`av_session_oauth=${state}`);
    expect(google.lastAuthorize?.codeChallenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(google.lastAuthorize?.redirectUri).toBe('http://localhost:4000/v1/auth/google/callback');
  });

  it('creates a verified account, signs it in and goes back to the page', async () => {
    profile('code-new', EMAILS.googleNew);
    const { state, cookie } = await start();
    const res = await callback({ code: 'code-new', state }, cookie);

    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(`${WEB_ORIGIN}/en/cali/saved`);
    const session = cookieOf(res, 'av_session');
    expect(session).not.toBeNull();
    const me = await fetch(server.url('/v1/me'), { headers: { cookie: session ?? '' } });
    expect(await me.json()).toMatchObject({
      data: { email: EMAILS.googleNew, name: 'Google Ana', locale: 'en', emailVerified: true },
    });
    const [user] = await migrator.db.select().from(users).where(eq(users.email, EMAILS.googleNew));
    expect(user?.passwordHash).toBeNull();
  });

  it('links an existing account with the same email, once', async () => {
    profile('code-existing', EMAILS.googleExisting);
    for (let i = 0; i < 2; i += 1) {
      const { state, cookie } = await start('?locale=es');
      const res = await callback({ code: 'code-existing', state }, cookie);
      expect(res.headers.get('location')).toBe(`${WEB_ORIGIN}/es`);
    }
    const [user] = await migrator.db
      .select({ id: users.id, verified: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.email, EMAILS.googleExisting));
    const links = await migrator.db
      .select()
      .from(oauthAccounts)
      .where(eq(oauthAccounts.userId, user?.id ?? ''));
    expect(links).toHaveLength(1);
    expect(user?.verified).not.toBeNull();
  });

  it('refuses an email Google has not verified', async () => {
    profile('code-unverified', EMAILS.googleUnverified, false);
    const { state, cookie } = await start();
    const res = await callback({ code: 'code-unverified', state }, cookie);
    expect(res.headers.get('location')).toBe(`${WEB_ORIGIN}/en/login?error=google`);
    expect(cookieOf(res, 'av_session')).toBeNull();
    const rows = await migrator.db
      .select()
      .from(users)
      .where(eq(users.email, EMAILS.googleUnverified));
    expect(rows).toHaveLength(0);
  });

  it('refuses a state from another browser, a reused state and an error from Google', async () => {
    profile('code-state', EMAILS.googleNew);
    const { state, cookie } = await start();
    const otherBrowser = await callback({ code: 'code-state', state }, 'av_session_oauth=other');
    expect(otherBrowser.headers.get('location')).toBe(`${WEB_ORIGIN}/es/ingresar?error=google`);

    const first = await callback({ code: 'code-state', state }, cookie);
    expect(first.headers.get('location')).toBe(`${WEB_ORIGIN}/en/cali/saved`);
    const reused = await callback({ code: 'code-state', state }, cookie);
    expect(reused.headers.get('location')).toMatch(/error=google$/);

    const fresh = await start();
    const denied = await callback({ error: 'access_denied', state: fresh.state }, fresh.cookie);
    expect(denied.headers.get('location')).toBe(`${WEB_ORIGIN}/en/login?error=google`);
  });

  it('ignores a next that is not a page of the web', async () => {
    profile('code-next', EMAILS.googleNew);
    const { state, cookie } = await start('?locale=en&next=https://evil.test');
    const res = await callback({ code: 'code-next', state }, cookie);
    expect(res.headers.get('location')).toBe(`${WEB_ORIGIN}/en`);
  });

  it('answers 404 when no Google client is configured', async () => {
    const without = createTestDeps({ google: null });
    const bare = await startServer(createApp(without));
    const res = await fetch(bare.url('/v1/auth/google'), { redirect: 'manual' });
    const back = await fetch(bare.url('/v1/auth/google/callback'), { redirect: 'manual' });
    await bare.close();
    await closeDeps(without);
    expect(res.status).toBe(404);
    expect(back.status).toBe(404);
  });

  it('keeps no session token in the database, only its hash', async () => {
    profile('code-hash', EMAILS.googleNew);
    const { state, cookie } = await start();
    const res = await callback({ code: 'code-hash', state }, cookie);
    const token = (cookieOf(res, 'av_session') ?? '').split('=')[1] ?? '';
    const rows = await migrator.db
      .select()
      .from(sessions)
      .where(inArray(sessions.tokenHash, [token, hashToken(token)]));
    expect(rows.map((row) => row.tokenHash)).toEqual([hashToken(token)]);
  });
});
