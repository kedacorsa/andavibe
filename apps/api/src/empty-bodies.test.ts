import type { DbClient } from '@andavibe/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../tests/content';
import {
  addMembership,
  createEmptyCity,
  createMigrator,
  createUser,
  removeUser,
} from '../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  writeHeaders,
} from '../tests/helpers';
import { type AppDeps, createApp } from './app';
import { createSession } from './lib/sessions';

// Control 14: every endpoint has a schema, also the writes that take no body. A body with
// any field is refused with 400 before anything changes.

const CITY = 'test-empty-bodies';
const EMAIL = 'empty-bodies@andavibe.test';
const EXTRA = { status: 'published', tenantId: '00000000-0000-4000-8000-000000000000' };

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let userId: string;
let placeId: string;
let routeId: string;
let memberId: string;
// An id that does not exist: the body is checked before the resource is looked up.
const ANY_ID = '00000000-0000-4000-8000-000000000001';

async function sessionCookie(mfa: 'pending' | 'verified'): Promise<string> {
  const { token } = await createSession(deps.db.db, { userId, staff: true, mfa });
  return `av_session=${token}`;
}

function post(path: string, cookie: string, body?: unknown, method = 'POST') {
  return fetch(server.url(path), {
    method,
    headers: writeHeaders(csrf, [cookie]),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  await removeCityWithContent(migrator, CITY);
  const cityId = await createEmptyCity(migrator, CITY, 'active');
  // The API caches each city slug's tenant id in Redis for 5 minutes. The city was just
  // created again with a new id, so an entry from an earlier run must go first.
  await resetRedis(deps);
  userId = await createUser(migrator, { email: EMAIL });
  // Admin, so the team endpoints answer too; the rest is the same for an editor.
  await addMembership(migrator, cityId, userId, 'admin');
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
  const created = await post(`/v1/${CITY}/admin/places`, await sessionCookie('verified'), {
    translations: { es: { name: 'Sin cuerpo' } },
  });
  placeId = ((await created.json()) as { data: { id: string } }).data.id;
  const route = await post(`/v1/${CITY}/admin/routes`, await sessionCookie('verified'), {
    translations: { es: { name: 'Ruta sin cuerpo' } },
  });
  routeId = ((await route.json()) as { data: { id: string } }).data.id;
  const team = await fetch(server.url(`/v1/${CITY}/admin/members`), {
    headers: { cookie: await sessionCookie('verified') },
  });
  memberId = ((await team.json()) as { data: { id: string }[] }).data[0]?.id ?? ANY_ID;
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await removeCityWithContent(migrator, CITY);
  await removeUser(migrator, EMAIL);
  await migrator.close();
  await closeDeps(deps);
});

describe('writes that take no body (control 14)', () => {
  const writes = (): [string, 'pending' | 'verified', string?][] => [
    [`/v1/${CITY}/admin/places/${placeId}/publish`, 'verified'],
    [`/v1/${CITY}/admin/places/${placeId}/unpublish`, 'verified'],
    [`/v1/${CITY}/admin/places/${placeId}/archive`, 'verified'],
    // Sprint 3: route transitions, and deleting media and team members.
    [`/v1/${CITY}/admin/routes/${routeId}/publish`, 'verified'],
    [`/v1/${CITY}/admin/routes/${routeId}/unpublish`, 'verified'],
    [`/v1/${CITY}/admin/routes/${routeId}/archive`, 'verified'],
    [`/v1/${CITY}/admin/media/${ANY_ID}`, 'verified', 'DELETE'],
    [`/v1/${CITY}/admin/members/${memberId}`, 'verified', 'DELETE'],
    [`/v1/${CITY}/admin/media/sign`, 'verified'],
    ['/v1/auth/2fa/setup', 'pending'],
    ['/v1/auth/logout', 'verified'],
  ];

  it('answer 400 to a body with extra fields, naming the field', async () => {
    for (const [path, mfa, method] of writes()) {
      const res = await post(path, await sessionCookie(mfa), EXTRA, method);
      const body = (await res.json()) as { error: { code: string; details: unknown[] } };

      expect(res.status, path).toBe(400);
      expect(body.error.code, path).toBe('validation_failed');
      expect(body.error.details, path).toContainEqual({
        path: 'body',
        code: 'unrecognized_keys',
      });
    }
  });

  it('change nothing when they refuse the body', async () => {
    const cookie = await sessionCookie('verified');
    await post(`/v1/${CITY}/admin/places/${placeId}/archive`, cookie, EXTRA);
    const res = await fetch(server.url(`/v1/${CITY}/admin/places/${placeId}`), {
      headers: { cookie },
    });

    expect(((await res.json()) as { data: { status: string } }).data.status).toBe('draft');
    // The member refused with a body is still in the team.
    await post(`/v1/${CITY}/admin/members/${memberId}`, cookie, EXTRA, 'DELETE');
    const team = await fetch(server.url(`/v1/${CITY}/admin/members`), { headers: { cookie } });
    expect(((await team.json()) as { data: { id: string }[] }).data.map((m) => m.id)).toContain(
      memberId,
    );
  });

  it('still work with an empty body or none at all', async () => {
    const cookie = await sessionCookie('verified');

    expect((await post(`/v1/${CITY}/admin/media/sign`, cookie, {})).status).toBe(200);
    expect((await post(`/v1/${CITY}/admin/media/sign`, cookie)).status).toBe(200);
    // Past validation, the publish rule answers: the draft has only its name.
    expect((await post(`/v1/${CITY}/admin/places/${placeId}/publish`, cookie)).status).toBe(422);
    expect((await post('/v1/auth/logout', cookie)).status).toBe(204);
  });
});
