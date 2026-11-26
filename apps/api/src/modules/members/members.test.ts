import { auditLog, authTokens, sessions, users } from '@andavibe/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeUser } from '../../../tests/fixtures';
import { createTestDeps, resetRedis } from '../../../tests/helpers';
import { dataOf, type PanelContext, setupPanel } from '../../../tests/panel';
import { MemoryMailer } from '../../lib/mailer';

const CITY = 'test-team-city';
const OTHER = 'test-team-other';
const PEOPLE = {
  admin: { email: 'team-admin@andavibe.test', role: 'admin' },
  secondAdmin: { email: 'team-second-admin@andavibe.test', role: 'admin' },
  editor: { email: 'team-editor@andavibe.test', role: 'editor' },
  otherAdmin: { email: 'team-other-admin@andavibe.test', otherRole: 'admin' },
  outsider: { email: 'team-outsider@andavibe.test' },
  superadmin: { email: 'team-superadmin@andavibe.test', isSuperadmin: true },
} as const;
const NEW_EMAIL = 'team-new@andavibe.test';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const SETUP_TIMEOUT_MS = 30_000;

interface Member {
  id: string;
  userId: string;
  email: string;
  role: string;
  pending: boolean;
}

let ctx: PanelContext<keyof typeof PEOPLE>;
const mailer = new MemoryMailer();
const base = (city = CITY) => `/v1/${city}/admin/members`;

beforeAll(async () => {
  ctx = await setupPanel({
    city: CITY,
    other: OTHER,
    people: PEOPLE,
    deps: createTestDeps({ mailer }),
  });
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(ctx.deps);
  mailer.messages.length = 0;
});

afterAll(async () => {
  await removeUser(ctx.migrator, NEW_EMAIL);
  await ctx.close();
});

async function team(cookie = ctx.cookies.admin): Promise<Member[]> {
  return dataOf<Member[]>(await ctx.call('GET', base(), cookie));
}

async function memberOf(name: keyof typeof PEOPLE): Promise<Member> {
  const member = (await team()).find((row) => row.userId === ctx.ids[name]);
  if (!member) throw new Error(`${name} is not in the team`);
  return member;
}

describe('every endpoint answers 401, 403 and 404 (docs/05-permisos.md)', () => {
  const endpoints = (id: string): [string, string, unknown][] => [
    ['GET', '', undefined],
    ['POST', '', { email: 'x@andavibe.test', role: 'editor' }],
    ['PATCH', `/${id}`, { role: 'editor' }],
    ['DELETE', `/${id}`, undefined],
  ];

  it('answers 401 without a session and 403 to an editor (criterion) or a stranger', async () => {
    const { id } = await memberOf('editor');
    for (const [method, path, body] of endpoints(id)) {
      expect((await ctx.call(method, `${base()}${path}`, undefined, body)).status).toBe(401);
      for (const who of ['editor', 'outsider', 'otherAdmin'] as const) {
        const res = await ctx.call(method, `${base()}${path}`, ctx.cookies[who], body);
        expect(res.status, `${who} ${method} ${path}`).toBe(403);
      }
    }
  });

  it('answers 404 to an admin of another city asking for a member of this one', async () => {
    const { id } = await memberOf('editor');
    for (const [method, path, body] of endpoints(id).slice(2)) {
      const res = await ctx.call(method, `${base(OTHER)}${path}`, ctx.cookies.otherAdmin, body);
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    expect((await ctx.call('DELETE', `${base()}/${UNKNOWN_ID}`, ctx.cookies.admin)).status).toBe(
      404,
    );
  });

  it('lets the superadmin in, as admin of any city', async () => {
    expect((await ctx.call('GET', base(), ctx.cookies.superadmin)).status).toBe(200);
  });
});

describe('roles (criterion: an admin cannot change their own role nor remove the last admin)', () => {
  it('refuses an admin changing their own role', async () => {
    const { id } = await memberOf('admin');

    const res = await ctx.call('PATCH', `${base()}/${id}`, ctx.cookies.admin, { role: 'editor' });

    expect(res.status).toBe(403);
    expect((await memberOf('admin')).role).toBe('admin');
  });

  it('refuses to demote or remove the last admin, and never gives superadmin', async () => {
    const second = await memberOf('secondAdmin');
    const first = await memberOf('admin');
    await dataOf(
      await ctx.call('PATCH', `${base()}/${second.id}`, ctx.cookies.admin, { role: 'editor' }),
    );

    const demote = await ctx.call('PATCH', `${base()}/${first.id}`, ctx.cookies.superadmin, {
      role: 'editor',
    });
    const remove = await ctx.call('DELETE', `${base()}/${first.id}`, ctx.cookies.superadmin);
    const leave = await ctx.call('DELETE', `${base()}/${first.id}`, ctx.cookies.admin);
    const superadmin = await ctx.call('PATCH', `${base()}/${second.id}`, ctx.cookies.admin, {
      role: 'superadmin',
    });

    expect(demote.status).toBe(409);
    expect(remove.status).toBe(409);
    expect(leave.status).toBe(409);
    expect(superadmin.status).toBe(400);
    await dataOf(
      await ctx.call('PATCH', `${base()}/${second.id}`, ctx.cookies.admin, { role: 'admin' }),
    );
  });

  it('closes the sessions of a member whose role changes (D-054)', async () => {
    const editor = await memberOf('editor');
    const before = await ctx.migrator.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.userId, ctx.ids.editor));

    await dataOf(
      await ctx.call('PATCH', `${base()}/${editor.id}`, ctx.cookies.admin, { role: 'admin' }),
    );
    const after = await ctx.migrator.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.userId, ctx.ids.editor));

    expect(before.length).toBeGreaterThan(0);
    expect(after).toEqual([]);
    expect((await ctx.call('GET', base(), ctx.cookies.editor)).status).toBe(401);
    await dataOf(
      await ctx.call('PATCH', `${base()}/${editor.id}`, ctx.cookies.admin, { role: 'editor' }),
    );
    ctx.cookies.editor = await ctx.signIn(ctx.ids.editor);
  });
});

describe('invitations (D-054)', () => {
  it('creates an account without password, sends a one-use link, and accepts it once', async () => {
    const invited = await dataOf<Member>(
      await ctx.call('POST', base(), ctx.cookies.admin, { email: NEW_EMAIL, role: 'editor' }),
      201,
    );
    const mail = mailer.messages.find((item) => item.to === NEW_EMAIL);
    const token = /token=([\w-]+)/.exec(mail?.text ?? '')?.[1] ?? '';
    const [tokenRow] = await ctx.migrator.db
      .select({ expiresAt: authTokens.expiresAt })
      .from(authTokens)
      .where(and(eq(authTokens.userId, invited.userId), eq(authTokens.kind, 'invite')));

    expect(invited).toMatchObject({ email: NEW_EMAIL, role: 'editor', pending: true });
    expect(mail?.text).toContain('http://localhost:3001/ingresar/invitacion?token=');
    // The same message in HTML, with the link as a button (D-059).
    expect(mail?.html).toContain('>Aceptar invitación</a>');
    expect(mail?.html).toContain(`href="http://localhost:3001/ingresar/invitacion?token=${token}"`);
    const hours = ((tokenRow?.expiresAt.getTime() ?? 0) - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(71.9);
    expect(hours).toBeLessThanOrEqual(72);

    const accept = (body: unknown) => ctx.call('POST', '/v1/auth/invite/accept', undefined, body);
    const first = await accept({ token, name: 'Nueva Editora', password: 'una-clave-larga' });
    const again = await accept({ token, name: 'Otra', password: 'otra-clave-larga' });
    const [user] = await ctx.migrator.db
      .select({ name: users.name, verified: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, invited.userId));

    expect(first.status).toBe(204);
    expect(again.status).toBe(400);
    expect(user?.name).toBe('Nueva Editora');
    expect(user?.verified).not.toBeNull();
    expect((await memberOf('admin')).role).toBe('admin');
    expect((await team()).find((row) => row.email === NEW_EMAIL)?.pending).toBe(false);
  });

  it('gives the role to an existing account with a notice, and refuses a member twice', async () => {
    const res = await ctx.call('POST', base(), ctx.cookies.admin, {
      email: PEOPLE.otherAdmin.email,
      role: 'editor',
    });
    const twice = await ctx.call('POST', base(), ctx.cookies.admin, {
      email: PEOPLE.editor.email.toUpperCase(),
      role: 'editor',
    });
    const mail = mailer.messages.find((item) => item.to === PEOPLE.otherAdmin.email);

    expect(res.status).toBe(201);
    expect(mail?.text).not.toContain('token=');
    expect(mail?.text).toContain('http://localhost:3001/ingresar');
    expect(twice.status).toBe(409);
  });

  it('removes a member and logs every team change with its author', async () => {
    const other = await memberOf('otherAdmin');

    const res = await ctx.call('DELETE', `${base()}/${other.id}`, ctx.cookies.admin);
    const actions = await ctx.migrator.withTenant({ tenantId: ctx.cityId }, (tx) =>
      tx
        .select({ action: auditLog.action, actorId: auditLog.actorId })
        .from(auditLog)
        .where(eq(auditLog.entityId, other.id)),
    );

    expect(res.status).toBe(204);
    expect((await team()).map((row) => row.userId)).not.toContain(ctx.ids.otherAdmin);
    expect(actions).toEqual(
      expect.arrayContaining([
        { action: 'member.invite', actorId: ctx.ids.admin },
        { action: 'member.remove', actorId: ctx.ids.admin },
      ]),
    );
  });
});
