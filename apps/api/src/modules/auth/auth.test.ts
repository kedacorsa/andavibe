import { authTokens, type DbClient, sessions, users } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addMembership,
  createMigrator,
  createUser,
  removeUser,
  tenantIdOf,
} from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  DEFAULT_RATE_LIMITS,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  TEST_SUPERADMIN_PASSWORD,
  testConfig,
  WEB_ORIGIN,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { MemoryCaptcha } from '../../lib/captcha';
import { MemoryMailer } from '../../lib/mailer';
import { hashToken, PENDING_MFA_SECONDS, PUBLIC_SESSION_SECONDS } from '../../lib/sessions';

const PASSWORD = 'a-good-test-password';
const VALID = MemoryCaptcha.VALID;
const EMAILS = {
  visitor: 'auth-visitor@andavibe.test',
  editor: 'auth-editor@andavibe.test',
  disabled: 'auth-disabled@andavibe.test',
  reset: 'auth-reset@andavibe.test',
  verify: 'auth-verify@andavibe.test',
} as const;
const GENERIC_401 = {
  error: { code: 'unauthenticated', message: 'Correo o contraseña incorrectos', details: [] },
};

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
// Built here and handed to the app, so the tests read it without casting deps.mailer.
const mailer = new MemoryMailer();

beforeAll(async () => {
  deps = createTestDeps({ mailer });
  migrator = createMigrator();
  await createUser(migrator, { email: EMAILS.visitor, password: PASSWORD });
  const editorId = await createUser(migrator, { email: EMAILS.editor, password: PASSWORD });
  await addMembership(migrator, await tenantIdOf(migrator, 'cali'), editorId, 'editor');
  await createUser(migrator, { email: EMAILS.disabled, password: PASSWORD, status: 'disabled' });
  await createUser(migrator, { email: EMAILS.reset, password: PASSWORD, locale: 'en' });
  await createUser(migrator, { email: EMAILS.verify, password: PASSWORD });
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await migrator.close();
  await closeDeps(deps);
});

function post(
  path: string,
  body: unknown,
  cookies: string[] = [],
  headers = writeHeaders(csrf, cookies),
) {
  return fetch(server.url(path), { method: 'POST', headers, body: JSON.stringify(body) });
}

function sessionCookie(res: Response): string {
  const cookie = res.headers.get('set-cookie') ?? '';
  const pair = cookie.split(';')[0] ?? '';
  if (!pair.startsWith('av_session=')) throw new Error('No session cookie');
  return pair;
}

async function signIn(email: string, password = PASSWORD): Promise<string> {
  const res = await post('/v1/auth/login', { email, password });
  if (res.status !== 200) throw new Error(`login failed with ${String(res.status)}`);
  return sessionCookie(res);
}

function me(cookie?: string) {
  return fetch(server.url('/v1/me'), { headers: cookie ? { cookie } : {} });
}

describe('POST /v1/auth/login', () => {
  it('opens a 30-day session for a public user and returns their data', async () => {
    const res = await post('/v1/auth/login', {
      email: 'Auth-Visitor@AndaVibe.test',
      password: PASSWORD,
    });
    const cookie = res.headers.get('set-cookie') ?? '';

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: {
        id: expect.any(String) as string,
        email: EMAILS.visitor,
        name: 'Test user',
        locale: 'es',
        isSuperadmin: false,
        emailVerified: false,
        mfa: 'not_required',
        cities: [],
      },
    });
    expect(cookie).toContain(`Max-Age=${String(PUBLIC_SESSION_SECONDS)}`);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it('gives an editor a 10-minute session that still owes two-factor, and lists their cities', async () => {
    const res = await post('/v1/auth/login', { email: EMAILS.editor, password: PASSWORD });
    const body = (await res.json()) as { data: { cities: unknown; mfa: string } };

    expect(res.headers.get('set-cookie')).toContain(`Max-Age=${String(PENDING_MFA_SECONDS)}`);
    expect(body.data.mfa).toBe('setup_required');
    expect(body.data.cities).toEqual([{ slug: 'cali', name: 'Cali', role: 'editor' }]);
  });

  it('lets the dev superadmin in with the seed password, pending its two-factor code', async () => {
    const res = await post('/v1/auth/login', {
      email: 'superadmin@andavibe.test',
      password: TEST_SUPERADMIN_PASSWORD,
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      data: { isSuperadmin: true, mfa: 'verify_required' },
    });
    expect(res.headers.get('set-cookie')).toContain(`Max-Age=${String(PENDING_MFA_SECONDS)}`);
  });

  it.each([
    ['a wrong password', EMAILS.visitor, 'not-the-password'],
    ['an unknown email', 'nobody@andavibe.test', PASSWORD],
    ['a disabled account', EMAILS.disabled, PASSWORD],
  ])('answers %s with the same generic 401', async (_case, email, password) => {
    const res = await post('/v1/auth/login', { email, password });

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(GENERIC_401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('rejects a login without the CSRF token', async () => {
    const res = await fetch(server.url('/v1/auth/login'), {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAILS.visitor, password: PASSWORD }),
    });

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: 'csrf_failed' } });
  });

  it('rejects fields outside the schema, such as isSuperadmin', async () => {
    const res = await post('/v1/auth/login', {
      email: EMAILS.visitor,
      password: PASSWORD,
      isSuperadmin: true,
    });

    expect(res.status).toBe(400);
  });

  it('replaces the session the browser already had', async () => {
    const first = await signIn(EMAILS.visitor);
    const second = sessionCookie(
      await post('/v1/auth/login', { email: EMAILS.visitor, password: PASSWORD }, [first]),
    );

    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(200);
  });
});

describe('login limits', () => {
  it('answers the sixth failed attempt with 429 and Retry-After (criterion)', async () => {
    const strict = createTestDeps({ rateLimits: DEFAULT_RATE_LIMITS });
    const strictServer = await startServer(createApp(strict));
    try {
      await resetRedis(strict);
      const pair = await getCsrf(strictServer);
      const attempt = (password: string) =>
        fetch(strictServer.url('/v1/auth/login'), {
          method: 'POST',
          headers: writeHeaders(pair),
          body: JSON.stringify({ email: EMAILS.visitor, password }),
        });

      for (let i = 0; i < 5; i += 1) expect((await attempt('wrong-password')).status).toBe(401);
      const sixth = await attempt('wrong-password');
      const evenRight = await attempt(PASSWORD);

      expect(sixth.status).toBe(429);
      expect(await sixth.json()).toMatchObject({ error: { code: 'rate_limited' } });
      expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThanOrEqual(15 * 60 - 5);
      expect(evenRight.status).toBe(429);
    } finally {
      await resetRedis(strict);
      await strictServer.close();
      await closeDeps(strict);
    }
  });
});

describe('POST /v1/auth/logout and GET /v1/me', () => {
  it('answers /v1/me with 401 without a session', async () => {
    const res = await me();

    expect(res.status).toBe(401);
  });

  it('closes the session and clears the cookie', async () => {
    const cookie = await signIn(EMAILS.visitor);
    const res = await post('/v1/auth/logout', {}, [cookie]);

    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/^av_session=; Max-Age=0/);
    expect((await me(cookie)).status).toBe(401);
  });

  it('answers logout with 401 without a session and 403 without CSRF', async () => {
    const cookie = await signIn(EMAILS.visitor);

    expect((await post('/v1/auth/logout', {})).status).toBe(401);
    expect(
      (
        await fetch(server.url('/v1/auth/logout'), {
          method: 'POST',
          headers: { origin: WEB_ORIGIN, cookie },
        })
      ).status,
    ).toBe(403);
  });
});

describe('password recovery', () => {
  const mailsTo = (email: string) => mailer.messages.filter((m) => m.to === email);

  it('answers the same whether the account exists or not, and mails only real accounts', async () => {
    const known = await post('/v1/auth/password/forgot', {
      email: EMAILS.reset,
      captchaToken: VALID,
    });
    const unknown = await post('/v1/auth/password/forgot', {
      email: 'nobody@andavibe.test',
      captchaToken: VALID,
    });

    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(await known.json()).toEqual(await unknown.json());
    await expect.poll(() => mailsTo(EMAILS.reset).length).toBe(1);
    expect(mailsTo('nobody@andavibe.test')).toHaveLength(0);
  });

  it('resets the password with the mailed link, closes old sessions and burns the token', async () => {
    const oldSession = await signIn(EMAILS.reset);
    mailer.messages.length = 0;
    await post('/v1/auth/password/forgot', { email: EMAILS.reset, captchaToken: VALID });
    await expect.poll(() => mailsTo(EMAILS.reset).length).toBe(1);
    const mail = mailsTo(EMAILS.reset)[0];
    const token = /token=([A-Za-z0-9_-]{43})/.exec(mail?.text ?? '')?.[1] ?? '';

    expect(mail?.subject).toBe('Reset your AndaVibe password');
    expect(mail?.text).toContain(`${WEB_ORIGIN}/en/reset?token=`);
    const [stored] = await deps.db.db
      .select()
      .from(authTokens)
      .where(eq(authTokens.tokenHash, hashToken(token)));
    expect(stored?.kind).toBe('password_reset');

    const reset = await post('/v1/auth/password/reset', {
      token,
      password: 'a-brand-new-password',
    });
    const reused = await post('/v1/auth/password/reset', {
      token,
      password: 'another-new-password',
    });

    expect(reset.status).toBe(204);
    expect((await me(oldSession)).status).toBe(401);
    expect(await signIn(EMAILS.reset, 'a-brand-new-password')).toMatch(/^av_session=/);
    expect(reused.status).toBe(400);
    expect(await reused.json()).toMatchObject({
      error: { details: [{ path: 'body.token', code: 'invalid_token' }] },
    });
  });

  it('rejects an expired token and a password shorter than 10 characters', async () => {
    const token = 'E'.repeat(43);
    const [user] = await deps.db.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, EMAILS.reset));
    await deps.db.db.insert(authTokens).values({
      userId: user?.id ?? '',
      kind: 'password_reset',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() - 1000),
    });

    expect(
      (await post('/v1/auth/password/reset', { token, password: 'long-enough-pass' })).status,
    ).toBe(400);
    expect((await post('/v1/auth/password/reset', { token, password: 'short' })).status).toBe(400);
  });
});

describe('POST /v1/auth/email/verify', () => {
  it('confirms the email with a one-use token inserted by hand (registration is sprint 5)', async () => {
    const token = 'V'.repeat(43);
    const [user] = await deps.db.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, EMAILS.verify));
    await deps.db.db.insert(authTokens).values({
      userId: user?.id ?? '',
      kind: 'email_verify',
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const first = await post('/v1/auth/email/verify', { token });
    const again = await post('/v1/auth/email/verify', { token });
    const cookie = await signIn(EMAILS.verify);
    const profile = (await (await me(cookie)).json()) as { data: { emailVerified: boolean } };

    expect(first.status).toBe(204);
    expect(again.status).toBe(400);
    expect(profile.data.emailVerified).toBe(true);
  });

  it('never stores a session token, only its hash', async () => {
    const cookie = await signIn(EMAILS.verify);
    const token = cookie.replace('av_session=', '');
    const rows = await deps.db.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));

    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
  });
});

describe('limits with real values, from several IPs (D-034)', () => {
  let strict: AppDeps;
  const memory = new MemoryMailer();
  let strictServer: RunningServer;
  let pair: CsrfPair;

  beforeAll(async () => {
    // One proxy in front, so the test can set each request's IP with X-Forwarded-For.
    strict = createTestDeps({
      config: { ...testConfig(), trustProxy: 1 },
      rateLimits: DEFAULT_RATE_LIMITS,
      mailer: memory,
    });
    strictServer = await startServer(createApp(strict));
  });

  beforeEach(async () => {
    await resetRedis(strict);
    pair = await getCsrf(strictServer);
  });

  afterAll(async () => {
    await resetRedis(strict);
    await strictServer.close();
    await closeDeps(strict);
  });

  function from(ip: string, path: string, body: unknown) {
    return fetch(strictServer.url(path), {
      method: 'POST',
      headers: { ...writeHeaders(pair), 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    });
  }

  it('lets the owner in from their IP after an attacker used up the attempts from another', async () => {
    for (let i = 0; i < 5; i += 1) {
      await from('203.0.113.10', '/v1/auth/login', {
        email: EMAILS.visitor,
        password: 'wrong-guess',
      });
    }
    const attacker = await from('203.0.113.10', '/v1/auth/login', {
      email: EMAILS.visitor,
      password: PASSWORD,
    });
    const owner = await from('198.51.100.20', '/v1/auth/login', {
      email: EMAILS.visitor,
      password: PASSWORD,
    });

    expect(attacker.status).toBe(429);
    expect(owner.status).toBe(200);
  });

  it('answers recovery with the same 202 every time and mails one account at most 3 times an hour', async () => {
    memory.messages.length = 0;
    const bodies: unknown[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await from(`192.0.2.${String(i)}`, '/v1/auth/password/forgot', {
        email: EMAILS.reset,
        captchaToken: VALID,
      });
      expect(res.status).toBe(202);
      bodies.push(await res.json());
    }
    // Let the background work of the last requests finish.
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect(memory.messages.filter((m) => m.to === EMAILS.reset)).toHaveLength(3);
  });
});
