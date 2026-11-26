import type { DbClient } from '@andavibe/db';
import { type AppDeps, createApp } from '../src/app';
import { createSession } from '../src/lib/sessions';
import { removeCityWithContent } from './content';
import { addMembership, createEmptyCity, createMigrator, createUser, removeUser } from './fixtures';
import {
  closeDeps,
  createTestDeps,
  type CsrfPair,
  getCsrf,
  resetRedis,
  type RunningServer,
  startServer,
  writeHeaders,
} from './helpers';

type Role = 'admin' | 'editor' | 'guide';

/** Who a panel test signs in as: a role in the main city, in the other one, or neither. */
export interface PanelPerson {
  email: string;
  role?: Role;
  otherRole?: Role;
  isSuperadmin?: boolean;
}

export interface PanelContext<Name extends string> {
  deps: AppDeps;
  migrator: DbClient;
  cityId: string;
  otherId: string;
  ids: Record<Name, string>;
  cookies: Record<Name, string>;
  /** A request as a browser of the panel would make it, with CSRF on writes. */
  call: (method: string, path: string, cookie?: string, body?: unknown) => Promise<Response>;
  /** A fresh session that already passed two-factor. */
  signIn: (userId: string) => Promise<string>;
  close: () => Promise<void>;
}

/**
 * Two empty active cities, people with roles and a running API, for the tests of the city
 * panel. Each person gets a session that already passed two-factor.
 */
export async function setupPanel<Name extends string>(input: {
  city: string;
  other: string;
  people: Record<Name, PanelPerson>;
  deps?: AppDeps;
}): Promise<PanelContext<Name>> {
  const deps = input.deps ?? createTestDeps();
  const migrator = createMigrator();
  for (const slug of [input.city, input.other]) await removeCityWithContent(migrator, slug);
  const cityId = await createEmptyCity(migrator, input.city, 'active');
  const otherId = await createEmptyCity(migrator, input.other, 'active');
  // The API caches each city slug's tenant id; the cities were just created again.
  await resetRedis(deps);

  const signIn = async (userId: string) => {
    const { token } = await createSession(deps.db.db, { userId, staff: true, mfa: 'verified' });
    return `av_session=${token}`;
  };
  const ids = {} as Record<Name, string>;
  const cookies = {} as Record<Name, string>;
  for (const [name, person] of Object.entries(input.people) as [Name, PanelPerson][]) {
    ids[name] = await createUser(migrator, {
      email: person.email,
      isSuperadmin: person.isSuperadmin ?? false,
      password: 'test-password-123',
    });
    if (person.role) await addMembership(migrator, cityId, ids[name], person.role);
    if (person.otherRole) await addMembership(migrator, otherId, ids[name], person.otherRole);
    cookies[name] = await signIn(ids[name]);
  }

  const server: RunningServer = await startServer(createApp(deps));
  const csrf: CsrfPair = await getCsrf(server);
  const call = (method: string, path: string, cookie?: string, body?: unknown) =>
    fetch(server.url(path), {
      method,
      headers:
        method === 'GET' ? { cookie: cookie ?? '' } : writeHeaders(csrf, cookie ? [cookie] : []),
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const close = async () => {
    await server.close();
    for (const slug of [input.city, input.other]) await removeCityWithContent(migrator, slug);
    for (const person of Object.values<PanelPerson>(input.people)) {
      await removeUser(migrator, person.email);
    }
    await migrator.close();
    await closeDeps(deps);
  };

  return { deps, migrator, cityId, otherId, ids, cookies, call, signIn, close };
}

/** The data of a successful answer; any other status fails with the body, to debug. */
export async function dataOf<T>(res: Response, status = 200): Promise<T> {
  if (res.status !== status) {
    throw new Error(`expected ${String(status)}, got ${String(res.status)}: ${await res.text()}`);
  }
  return ((await res.json()) as { data: T }).data;
}
