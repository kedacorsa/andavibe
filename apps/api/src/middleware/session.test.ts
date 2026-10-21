import { type DbClient, sessions } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMigrator, createUser, removeUser } from '../../tests/fixtures';
import { closeDeps, createTestDeps, type RunningServer, startServer } from '../../tests/helpers';
import type { AppDeps } from '../app';
import {
  createSession,
  hashToken,
  PUBLIC_SESSION_SECONDS,
  STAFF_SESSION_SECONDS,
} from '../lib/sessions';
import { errorHandler } from './errors';
import { requireSession, session } from './session';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const PUBLIC_EMAIL = 'session-public@andavibe.test';
const STAFF_EMAIL = 'session-staff@andavibe.test';
const DISABLED_EMAIL = 'session-disabled@andavibe.test';

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let publicUserId: string;
let staffUserId: string;
let disabledUserId: string;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  publicUserId = await createUser(migrator, { email: PUBLIC_EMAIL });
  staffUserId = await createUser(migrator, { email: STAFF_EMAIL, isSuperadmin: true });
  disabledUserId = await createUser(migrator, { email: DISABLED_EMAIL, status: 'disabled' });

  const app = express();
  app.get('/probe', session(deps), requireSession, (_req, res) => {
    res.json({ data: res.locals.session?.user });
  });
  app.use(errorHandler(deps.logger));
  server = await startServer(app);
});

afterAll(async () => {
  await server.close();
  for (const email of [PUBLIC_EMAIL, STAFF_EMAIL, DISABLED_EMAIL]) {
    await removeUser(migrator, email);
  }
  await migrator.close();
  await closeDeps(deps);
});

function probe(token?: string) {
  return fetch(server.url('/probe'), {
    headers: token ? { cookie: `av_session=${token}` } : {},
  });
}

async function sessionRow(token: string) {
  const [row] = await deps.db.db
    .select()
    .from(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)));
  return row;
}

describe('session middleware', () => {
  it('answers 401 without a session cookie', async () => {
    const res = await probe();

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: 'unauthenticated' } });
  });

  it('accepts a valid session and exposes only id, superadmin flag and locale', async () => {
    const { token } = await createSession(deps.db.db, { userId: publicUserId, staff: false });
    const res = await probe(token);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: { id: publicUserId, isSuperadmin: false, locale: 'es' },
    });
  });

  it('stores only the hash of the token', async () => {
    const { token } = await createSession(deps.db.db, { userId: publicUserId, staff: false });
    const row = await sessionRow(token);

    expect(row?.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('rejects an unknown token and clears the cookie', async () => {
    const res = await probe('not-a-real-session-token');

    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toMatch(/^av_session=; Max-Age=0;/);
  });

  it('gives public users 30 days and staff 12 hours', async () => {
    const pub = await createSession(deps.db.db, { userId: publicUserId, staff: false });
    const staff = await createSession(deps.db.db, { userId: staffUserId, staff: true });

    expect(pub.maxAgeSeconds).toBe(PUBLIC_SESSION_SECONDS);
    expect(staff.maxAgeSeconds).toBe(STAFF_SESSION_SECONDS);
    expect((await sessionRow(pub.token))?.idleTimeoutSeconds).toBeNull();
    expect((await sessionRow(staff.token))?.idleTimeoutSeconds).toBe(2 * 60 * 60);
  });

  it('ends a staff session after 2 hours without use', async () => {
    const { token } = await createSession(
      deps.db.db,
      { userId: staffUserId, staff: true },
      new Date(Date.now() - 2 * HOUR - 60_000),
    );
    const res = await probe(token);

    expect(res.status).toBe(401);
    expect(await sessionRow(token)).toBeUndefined();
  });

  it('ends a staff session 12 hours after sign-in, even if it is in use', async () => {
    const { token } = await createSession(
      deps.db.db,
      { userId: staffUserId, staff: true },
      new Date(Date.now() - 12 * HOUR - 60_000),
    );
    await deps.db.db
      .update(sessions)
      .set({ lastSeenAt: new Date() })
      .where(eq(sessions.tokenHash, hashToken(token)));
    const res = await probe(token);

    expect(res.status).toBe(401);
    expect(await sessionRow(token)).toBeUndefined();
  });

  it('keeps a staff session that is still within both limits', async () => {
    const { token } = await createSession(
      deps.db.db,
      { userId: staffUserId, staff: true },
      new Date(Date.now() - HOUR),
    );

    expect((await probe(token)).status).toBe(200);
  });

  it('renews a public session that is in use, with a fresh cookie', async () => {
    const { token } = await createSession(
      deps.db.db,
      { userId: publicUserId, staff: false },
      new Date(Date.now() - 2 * DAY),
    );
    const res = await probe(token);
    const row = await sessionRow(token);

    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain(`Max-Age=${String(PUBLIC_SESSION_SECONDS)}`);
    expect(row?.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
  });

  it('rejects the session of a disabled user', async () => {
    const { token } = await createSession(deps.db.db, { userId: disabledUserId, staff: false });

    expect((await probe(token)).status).toBe(401);
    expect(await sessionRow(token)).toBeUndefined();
  });

  it('sets session cookies httpOnly, Secure and SameSite=Lax', async () => {
    const { token } = await createSession(
      deps.db.db,
      { userId: publicUserId, staff: false },
      new Date(Date.now() - 2 * DAY),
    );
    const cookie = (await probe(token)).headers.get('set-cookie') ?? '';

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
  });
});
