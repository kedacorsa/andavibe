import type { DbClient } from '@andavibe/db';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addMembership,
  createEmptyCity,
  createMigrator,
  createUser,
  removeEmptyCity,
  removeUser,
  tenantIdOf,
} from '../../tests/fixtures';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../tests/helpers';
import type { AppDeps } from '../app';
import { createSession } from '../lib/sessions';
import { authorize } from './authorize';
import { errorHandler } from './errors';
import { session } from './session';
import { tenant } from './tenant';

const OTHER_CITY = 'test-authorize-city';
const USERS = {
  editor: 'authz-editor@andavibe.test',
  admin: 'authz-admin@andavibe.test',
  otherCityAdmin: 'authz-other-admin@andavibe.test',
  business: 'authz-business@andavibe.test',
  superadmin: 'authz-superadmin@andavibe.test',
  publicUser: 'authz-public@andavibe.test',
} as const;
type Who = keyof typeof USERS;

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
const cookies = {} as Record<Who, string>;

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  const cali = await tenantIdOf(migrator, 'cali');
  const other = await createEmptyCity(migrator, OTHER_CITY, 'active');
  // The API caches each city slug's tenant id in Redis for 5 minutes. The city was just
  // created again with a new id, so an entry from an earlier run must go first.
  await resetRedis(deps);

  const ids = {} as Record<Who, string>;
  for (const [who, email] of Object.entries(USERS) as [Who, string][]) {
    ids[who] = await createUser(migrator, { email, isSuperadmin: who === 'superadmin' });
    const { token } = await createSession(deps.db.db, { userId: ids[who], staff: true });
    cookies[who] = `av_session=${token}`;
  }
  await addMembership(migrator, cali, ids.editor, 'editor');
  await addMembership(migrator, cali, ids.admin, 'admin');
  await addMembership(migrator, cali, ids.business, 'business');
  await addMembership(migrator, other, ids.otherCityAdmin, 'admin');

  const app = express();
  const city = [tenant(deps), session(deps)];
  app.get('/v1/:city/edit', ...city, authorize(deps, 'content.edit'), (_req, res) => {
    res.json({ data: { role: res.locals.role } });
  });
  app.get('/v1/:city/zones', ...city, authorize(deps, 'zones.manage'), (_req, res) => {
    res.json({ data: { role: res.locals.role } });
  });
  app.get('/platform', session(deps), authorize(deps, 'platform.tenants'), (_req, res) => {
    res.json({ data: { role: res.locals.role } });
  });
  app.use(errorHandler(deps.logger));
  server = await startServer(app);
});

afterAll(async () => {
  await server.close();
  for (const email of Object.values(USERS)) await removeUser(migrator, email);
  await removeEmptyCity(migrator, OTHER_CITY);
  await migrator.close();
  await closeDeps(deps);
});

async function statusFor(path: string, who?: Who): Promise<number> {
  const res = await fetch(server.url(path), {
    headers: who ? { cookie: cookies[who] } : {},
  });
  return res.status;
}

describe('authorize', () => {
  it('answers 401 without a session', async () => {
    expect(await statusFor('/v1/cali/edit')).toBe(401);
  });

  it.each<[Who, number, number]>([
    // who, content.edit in Cali, zones.manage in Cali
    ['editor', 200, 403],
    ['admin', 200, 200],
    ['superadmin', 200, 200],
    ['otherCityAdmin', 403, 403],
    ['business', 403, 403],
    ['publicUser', 403, 403],
  ])('%s: content.edit %s, zones.manage %s', async (who, edit, zones) => {
    expect(await statusFor('/v1/cali/edit', who)).toBe(edit);
    expect(await statusFor('/v1/cali/zones', who)).toBe(zones);
  });

  it('reads the role from the city in the route, not from any city', async () => {
    expect(await statusFor(`/v1/${OTHER_CITY}/zones`, 'otherCityAdmin')).toBe(200);
    expect(await statusFor(`/v1/${OTHER_CITY}/edit`, 'editor')).toBe(403);
  });

  it('keeps platform actions for the superadmin', async () => {
    expect(await statusFor('/platform', 'superadmin')).toBe(200);
    expect(await statusFor('/platform', 'admin')).toBe(403);
    expect(await statusFor('/platform')).toBe(401);
  });

  it('exposes the resolved role to the handler', async () => {
    const res = await fetch(server.url('/v1/cali/edit'), { headers: { cookie: cookies.editor } });

    expect(await res.json()).toEqual({ data: { role: 'editor' } });
  });
});
