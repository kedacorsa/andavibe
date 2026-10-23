import { type DbClient, sessions, users } from '@andavibe/db';
import { base32Decode, generateTotp, TOTP_STEP_SECONDS } from '@andavibe/shared/totp';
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
  TEST_SUPERADMIN_TOTP_SECRET,
  WEB_ORIGIN,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { hashToken, STAFF_SESSION_SECONDS } from '../../lib/sessions';

const PASSWORD = 'a-good-test-password';
const EMAILS = {
  editor: 'mfa-editor@andavibe.test',
  fresh: 'mfa-fresh@andavibe.test',
  visitor: 'mfa-visitor@andavibe.test',
  guide: 'mfa-guide@andavibe.test',
  limited: 'mfa-limited@andavibe.test',
} as const;
// Paths that only exist behind the panel guard; with it passed, they answer 404.
const CITY_PANEL = '/v1/cali/admin/probe';
const PLATFORM_PANEL = '/v1/admin/probe';

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  const caliId = await tenantIdOf(migrator, 'cali');
  for (const email of [EMAILS.editor, EMAILS.fresh, EMAILS.limited]) {
    const id = await createUser(migrator, { email, password: PASSWORD });
    await addMembership(migrator, caliId, id, 'editor');
  }
  await createUser(migrator, { email: EMAILS.visitor, password: PASSWORD });
  const guideId = await createUser(migrator, { email: EMAILS.guide, password: PASSWORD });
  await addMembership(migrator, caliId, guideId, 'guide');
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

function sessionCookie(res: Response): string {
  const pair = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  if (!pair.startsWith('av_session=')) throw new Error('No session cookie');
  return pair;
}

function post(target: RunningServer, path: string, body: unknown, cookie?: string) {
  return fetch(target.url(path), {
    method: 'POST',
    headers: writeHeaders(csrf, cookie ? [cookie] : []),
    body: JSON.stringify(body),
  });
}

async function signIn(email: string, password = PASSWORD, target = server): Promise<string> {
  const res = await post(target, '/v1/auth/login', { email, password });
  if (res.status !== 200) throw new Error(`login failed with ${String(res.status)}`);
  return sessionCookie(res);
}

function get(path: string, cookie: string) {
  return fetch(server.url(path), { headers: { cookie } });
}

async function errorCode(res: Response): Promise<string> {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

/** Signs in, sets up two-factor and returns the pending cookie and the secret key. */
async function signInAndSetUp(email: string): Promise<{ cookie: string; key: Buffer }> {
  const cookie = await signIn(email);
  const res = await post(server, '/v1/auth/2fa/setup', {}, cookie);
  const { data } = (await res.json()) as { data: { secret: string } };
  return { cookie, key: base32Decode(data.secret) };
}

describe('two-factor for the panel', () => {
  it('keeps an editor with the right password out of the panel until the code (criterion)', async () => {
    const cookie = await signIn(EMAILS.fresh);
    const res = await get(CITY_PANEL, cookie);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: 'mfa_required', message: 'Falta validar el doble factor', details: [] },
    });
    // The rest of the account still works while the code is pending.
    expect((await get('/v1/me', cookie)).status).toBe(200);
  });

  it('keeps the superadmin out of the platform panel until the code', async () => {
    const cookie = await signIn('superadmin@andavibe.test', TEST_SUPERADMIN_PASSWORD);

    expect(await errorCode(await get(PLATFORM_PANEL, cookie))).toBe('mfa_required');
    expect(await errorCode(await get(CITY_PANEL, cookie))).toBe('mfa_required');
  });

  it('lets a public user or a guide past the two-factor guard; permissions answer them', async () => {
    for (const email of [EMAILS.visitor, EMAILS.guide]) {
      const cookie = await signIn(email);
      const me = (await (await get('/v1/me', cookie)).json()) as { data: { mfa: string } };

      expect(me.data.mfa).toBe('not_required');
      expect((await get(CITY_PANEL, cookie)).status).toBe(404);
    }
  });

  it('answers 401 without a session', async () => {
    const res = await fetch(server.url(CITY_PANEL));

    expect(await errorCode(res)).toBe('unauthenticated');
  });
});

describe('POST /v1/auth/2fa/setup and /verify', () => {
  it('sets up, verifies and swaps the session for a verified one with a new token', async () => {
    const pendingCookie = await signIn(EMAILS.editor);
    const setup = await post(server, '/v1/auth/2fa/setup', {}, pendingCookie);
    const { data } = (await setup.json()) as { data: { secret: string; otpauthUri: string } };

    expect(setup.status).toBe(200);
    expect(data.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(data.otpauthUri).toBe(
      `otpauth://totp/AndaVibe:mfa-editor%40andavibe.test?secret=${data.secret}&issuer=AndaVibe&algorithm=SHA1&digits=6&period=30`,
    );
    const [stored] = await migrator.db.select().from(users).where(eq(users.email, EMAILS.editor));
    expect(stored?.totpSecretEnc).toMatch(/^v1\./);
    expect(stored?.totpSecretEnc).not.toContain(data.secret);
    expect(stored?.totpEnabledAt).toBeNull();

    const verify = await post(
      server,
      '/v1/auth/2fa/verify',
      { code: generateTotp(base32Decode(data.secret)) },
      pendingCookie,
    );
    const verifiedCookie = sessionCookie(verify);

    expect(verify.status).toBe(200);
    expect(((await verify.json()) as { data: { mfa: string } }).data.mfa).toBe('verified');
    expect(verify.headers.get('set-cookie')).toContain(`Max-Age=${String(STAFF_SESSION_SECONDS)}`);
    expect(verifiedCookie).not.toBe(pendingCookie);
    expect((await get('/v1/me', pendingCookie)).status).toBe(401);
    expect((await get(CITY_PANEL, verifiedCookie)).status).toBe(404);
    const token = verifiedCookie.slice('av_session='.length);
    const [row] = await migrator.db
      .select({ mfaVerifiedAt: sessions.mfaVerifiedAt })
      .from(sessions)
      .where(eq(sessions.tokenHash, hashToken(token)));
    expect(row?.mfaVerifiedAt).toBeInstanceOf(Date);

    // Once active, setup is refused and the next sign-in asks for a code.
    const again = await signIn(EMAILS.editor);
    expect(
      ((await (await get('/v1/me', again)).json()) as { data: { mfa: string } }).data.mfa,
    ).toBe('verify_required');
    expect((await post(server, '/v1/auth/2fa/setup', {}, again)).status).toBe(409);
  });

  it('never accepts the same code twice', async () => {
    const { cookie, key } = await signInAndSetUp(EMAILS.fresh);
    const code = generateTotp(key);

    expect((await post(server, '/v1/auth/2fa/verify', { code }, cookie)).status).toBe(200);
    const second = await signIn(EMAILS.fresh);
    const replay = await post(server, '/v1/auth/2fa/verify', { code }, second);

    expect(replay.status).toBe(400);
    expect(await replay.json()).toMatchObject({
      error: { code: 'validation_failed', details: [{ path: 'body.code', code: 'invalid_code' }] },
    });
    // The next step's code still works.
    const next = generateTotp(key, Date.now() + TOTP_STEP_SECONDS * 1000);
    expect((await post(server, '/v1/auth/2fa/verify', { code: next }, second)).status).toBe(200);
  });

  it('lets the dev superadmin in with the seed secret', async () => {
    const cookie = await signIn('superadmin@andavibe.test', TEST_SUPERADMIN_PASSWORD);
    const res = await post(
      server,
      '/v1/auth/2fa/verify',
      { code: generateTotp(base32Decode(TEST_SUPERADMIN_TOTP_SECRET)) },
      cookie,
    );

    expect(res.status).toBe(200);
    expect((await get(PLATFORM_PANEL, sessionCookie(res))).status).toBe(404);
  });

  it('answers 409 to a code before setup and 400 to a code that is not six digits', async () => {
    const cookie = await signIn(EMAILS.limited);

    expect((await post(server, '/v1/auth/2fa/verify', { code: '123456' }, cookie)).status).toBe(
      409,
    );
    expect((await post(server, '/v1/auth/2fa/verify', { code: '12345' }, cookie)).status).toBe(400);
  });

  it('refuses two-factor to an account that does not need it, with 403', async () => {
    const cookie = await signIn(EMAILS.visitor);

    expect((await post(server, '/v1/auth/2fa/setup', {}, cookie)).status).toBe(403);
    expect((await post(server, '/v1/auth/2fa/verify', { code: '123456' }, cookie)).status).toBe(
      403,
    );
  });

  it('answers 401 without a session and 403 without CSRF', async () => {
    const cookie = await signIn(EMAILS.limited);

    expect((await post(server, '/v1/auth/2fa/setup', {})).status).toBe(401);
    const noCsrf = await fetch(server.url('/v1/auth/2fa/setup'), {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, cookie },
    });
    expect(await errorCode(noCsrf)).toBe('csrf_failed');
  });
});

describe('two-factor limits with real values', () => {
  let limitedDeps: AppDeps;
  let limitedServer: RunningServer;

  beforeAll(async () => {
    limitedDeps = createTestDeps({ rateLimits: DEFAULT_RATE_LIMITS });
    limitedServer = await startServer(createApp(limitedDeps));
  });

  afterAll(async () => {
    await limitedServer.close();
    await closeDeps(limitedDeps);
  });

  it('answers the sixth wrong code with 429 and Retry-After, even with the right one', async () => {
    const cookie = await signIn(EMAILS.limited, PASSWORD, limitedServer);
    const setup = await post(limitedServer, '/v1/auth/2fa/setup', {}, cookie);
    const { data } = (await setup.json()) as { data: { secret: string } };
    const right = generateTotp(base32Decode(data.secret));
    const wrong = right === '000000' ? '111111' : '000000';

    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await post(limitedServer, '/v1/auth/2fa/verify', { code: wrong }, cookie);
      expect(res.status).toBe(400);
    }
    const blocked = await post(limitedServer, '/v1/auth/2fa/verify', { code: right }, cookie);

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});
