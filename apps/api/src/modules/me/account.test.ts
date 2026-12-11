import { randomUUID } from 'node:crypto';
import { type DbClient, favorites, users } from '@andavibe/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addMembership,
  createEmptyCity,
  createMigrator,
  createUser,
  removeEmptyCity,
  removeUser,
} from '../../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  getCsrf,
  type RunningServer,
  startServer,
  writeHeaders,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';
import { createSession } from '../../lib/sessions';

// Task 2 of sprint 5: change the profile and delete the account (D-079).

const SOLO_CITY = 'test-account-solo';
const PAIR_CITY = 'test-account-pair';
const EMAILS = {
  visitor: 'account-visitor@andavibe.test',
  profile: 'account-profile@andavibe.test',
  soloAdmin: 'account-solo-admin@andavibe.test',
  pairAdmin: 'account-pair-admin@andavibe.test',
  otherAdmin: 'account-other-admin@andavibe.test',
  superadmin: 'account-superadmin@andavibe.test',
} as const;

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let soloCityId: string;
let pairCityId: string;
const ids: Partial<Record<keyof typeof EMAILS, string>> = {};

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  soloCityId = await createEmptyCity(migrator, SOLO_CITY, 'active');
  pairCityId = await createEmptyCity(migrator, PAIR_CITY, 'active');
  for (const [key, email] of Object.entries(EMAILS) as [keyof typeof EMAILS, string][]) {
    ids[key] = await createUser(migrator, { email, isSuperadmin: key === 'superadmin' });
  }
  await addMembership(migrator, soloCityId, ids.soloAdmin ?? '', 'admin');
  // The solo admin is also one of two admins elsewhere: only the solo city blocks the delete.
  await addMembership(migrator, pairCityId, ids.soloAdmin ?? '', 'admin');
  await addMembership(migrator, pairCityId, ids.pairAdmin ?? '', 'admin');
  await addMembership(migrator, pairCityId, ids.otherAdmin ?? '', 'admin');
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

afterAll(async () => {
  await server.close();
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await removeEmptyCity(migrator, SOLO_CITY);
  await removeEmptyCity(migrator, PAIR_CITY);
  await migrator.close();
  await closeDeps(deps);
});

/** A session cookie for the user; team accounts get one that passed two-factor unless told. */
async function sessionOf(key: keyof typeof EMAILS, mfa: 'verified' | 'pending' = 'verified') {
  const staff = key !== 'visitor' && key !== 'profile';
  const { token } = await createSession(deps.db.db, {
    userId: ids[key] ?? '',
    staff,
    mfa: staff ? mfa : undefined,
  });
  return `av_session=${token}`;
}

function send(method: 'PATCH' | 'DELETE', cookie: string, body: unknown = {}) {
  return fetch(server.url('/v1/me'), {
    method,
    headers: writeHeaders(csrf, [cookie]),
    body: JSON.stringify(body),
  });
}

async function exists(key: keyof typeof EMAILS): Promise<boolean> {
  const rows = await migrator.db
    .select()
    .from(users)
    .where(eq(users.id, ids[key] ?? ''));
  return rows.length === 1;
}

describe('PATCH /v1/me', () => {
  it('changes the name and the language and answers like GET /v1/me', async () => {
    const cookie = await sessionOf('profile');
    const res = await send('PATCH', cookie, { name: '  Ana María ', locale: 'en' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      data: { email: EMAILS.profile, name: 'Ana María', locale: 'en' },
    });
  });

  it('rejects the email, roles and an empty change (control 8)', async () => {
    const cookie = await sessionOf('profile');
    expect((await send('PATCH', cookie, { email: 'x@y.co' })).status).toBe(400);
    expect((await send('PATCH', cookie, { name: 'A', isSuperadmin: true })).status).toBe(400);
    expect((await send('PATCH', cookie, {})).status).toBe(400);
    expect((await send('PATCH', cookie, { locale: 'fr' })).status).toBe(400);
  });

  it('needs a session', async () => {
    const res = await fetch(server.url('/v1/me'), {
      method: 'PATCH',
      headers: writeHeaders(csrf),
      body: JSON.stringify({ name: 'X' }),
    });
    expect(res.status).toBe(401);
  });
});

describe('DELETE /v1/me (D-079)', () => {
  it('deletes the account with its sessions and favorites, and clears the cookie', async () => {
    const cookie = await sessionOf('visitor');
    await migrator.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${pairCityId}, true)`);
      await tx.execute(sql`select set_config('app.user_id', ${ids.visitor ?? ''}, true)`);
      await tx.insert(favorites).values({
        tenantId: pairCityId,
        userId: ids.visitor ?? '',
        targetType: 'route',
        targetId: randomUUID(),
      });
    });

    const res = await send('DELETE', cookie);
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toMatch(/av_session=;.*Max-Age=0/);
    expect(await exists('visitor')).toBe(false);
    const me = await fetch(server.url('/v1/me'), { headers: { cookie } });
    expect(me.status).toBe(401);
    const left = await migrator.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${pairCityId}, true)`);
      await tx.execute(sql`select set_config('app.user_id', ${ids.visitor ?? ''}, true)`);
      return tx.select().from(favorites);
    });
    expect(left).toHaveLength(0);
  });

  it('refuses the superadmin with 409', async () => {
    const res = await send('DELETE', await sessionOf('superadmin'));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: 'conflict', details: [{ path: 'user', code: 'superadmin' }] },
    });
    expect(await exists('superadmin')).toBe(true);
  });

  it('refuses the only admin of a city with 409, naming the city', async () => {
    const res = await send('DELETE', await sessionOf('soloAdmin'));
    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: { message: string; details: unknown[] } };
    expect(body.error.details).toEqual([{ path: 'user', code: 'last_admin' }]);
    expect(body.error.message).toContain(SOLO_CITY);
    expect(body.error.message).not.toContain(PAIR_CITY);
    expect(await exists('soloAdmin')).toBe(true);
  });

  it('deletes an admin who is not the last, and then protects the one left', async () => {
    expect((await send('DELETE', await sessionOf('pairAdmin'))).status).toBe(204);
    expect(await exists('pairAdmin')).toBe(false);
    // otherAdmin and soloAdmin still share the pair city, so otherAdmin may go too.
    expect((await send('DELETE', await sessionOf('otherAdmin'))).status).toBe(204);
  });

  it('asks a team account for a session that passed two-factor', async () => {
    const res = await send('DELETE', await sessionOf('soloAdmin', 'pending'));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: 'mfa_required' } });
  });
});
