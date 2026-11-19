import { type DbClient, users } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../../../tests/content';
import {
  addMembership,
  createEmptyCity,
  createMigrator,
  createUser,
  removeUser,
  tenantIdOf,
} from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

const PASSWORD = 'a-good-test-password';
const OTHER_CITY = 'test-me-city';
const EMAILS = {
  visitor: 'me-visitor@andavibe.test',
  member: 'me-member@andavibe.test',
  colleague: 'me-colleague@andavibe.test',
  superadmin: 'me-superadmin@andavibe.test',
} as const;

interface MeBody {
  data: {
    id: string;
    email: string;
    name: string;
    locale: string;
    isSuperadmin: boolean;
    emailVerified: boolean;
    cities: { slug: string; name: string; role: string }[];
  };
}

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  const caliId = await tenantIdOf(migrator, 'cali');
  await removeCityWithContent(migrator, OTHER_CITY);
  const otherId = await createEmptyCity(migrator, OTHER_CITY, 'active');

  await createUser(migrator, { email: EMAILS.visitor, password: PASSWORD, locale: 'en' });
  const memberId = await createUser(migrator, { email: EMAILS.member, password: PASSWORD });
  await addMembership(migrator, caliId, memberId, 'editor');
  await addMembership(migrator, otherId, memberId, 'admin');
  await migrator.db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, memberId));
  const colleagueId = await createUser(migrator, { email: EMAILS.colleague, password: PASSWORD });
  await addMembership(migrator, otherId, colleagueId, 'editor');
  await createUser(migrator, { email: EMAILS.superadmin, password: PASSWORD, isSuperadmin: true });

  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeCityWithContent(migrator, OTHER_CITY);
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await migrator.close();
  await closeDeps(deps);
});

async function signIn(email: string): Promise<string> {
  const res = await fetch(server.url('/v1/auth/login'), {
    method: 'POST',
    headers: writeHeaders(csrf),
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (res.status !== 200) throw new Error(`login failed with ${String(res.status)}`);
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

function me(cookie?: string) {
  return fetch(server.url('/v1/me'), { headers: cookie ? { cookie } : {} });
}

describe('GET /v1/me', () => {
  it('answers 401 in the standard format without a session', async () => {
    const res = await me();

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: { code: 'unauthenticated', message: 'Debes iniciar sesión', details: [] },
    });
  });

  it('answers 401 to a session token that does not exist', async () => {
    const res = await me('av_session=not-a-real-session-token');

    expect(res.status).toBe(401);
  });

  it('returns only the schema fields for a public user, with no cities', async () => {
    const res = await me(await signIn(EMAILS.visitor));
    const body = (await res.json()) as MeBody;

    expect(res.status).toBe(200);
    expect(Object.keys(body.data).sort()).toEqual(
      ['cities', 'email', 'emailVerified', 'id', 'isSuperadmin', 'locale', 'mfa', 'name'].sort(),
    );
    expect(body.data).toMatchObject({
      email: EMAILS.visitor,
      locale: 'en',
      isSuperadmin: false,
      emailVerified: false,
      mfa: 'not_required',
      cities: [],
    });
  });

  it('lists every city of a member with its role, and nobody else’s memberships', async () => {
    const res = await me(await signIn(EMAILS.member));
    const body = (await res.json()) as MeBody;

    expect(res.status).toBe(200);
    expect(body.data.emailVerified).toBe(true);
    expect(body.data.cities).toEqual([
      { slug: 'cali', name: 'Cali', role: 'editor' },
      { slug: OTHER_CITY, name: OTHER_CITY, role: 'admin' },
    ]);
  });

  it('marks the superadmin, who has no memberships of their own', async () => {
    const res = await me(await signIn(EMAILS.superadmin));
    const body = (await res.json()) as MeBody;

    expect(body.data.isSuperadmin).toBe(true);
    expect(body.data.cities).toEqual([]);
  });

  it('is never cached', async () => {
    const res = await me(await signIn(EMAILS.visitor));

    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-cache')).toBeNull();
  });
});
