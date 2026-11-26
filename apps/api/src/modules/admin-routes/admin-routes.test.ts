import { auditLog, categories, type DbClient, media } from '@andavibe/db';
import { and, asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../../../tests/content';
import {
  addMembership,
  createEmptyCity,
  createMigrator,
  createUser,
  removeUser,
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
import { createSession } from '../../lib/sessions';

const CITY = 'test-routes-city';
const OTHER = 'test-routes-other';
const EMAILS = {
  editor: 'routes-editor@andavibe.test',
  admin: 'routes-admin@andavibe.test',
  otherEditor: 'routes-other-editor@andavibe.test',
  visitor: 'routes-visitor@andavibe.test',
  guide: 'routes-guide@andavibe.test',
} as const;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const SETUP_TIMEOUT_MS = 30_000;

interface Issue {
  path: string;
  code: string;
}
interface Route {
  id: string;
  slug: string;
  status: string;
  mode: string;
  distanceKm: number | null;
  stops: {
    id: string;
    position: number;
    note: { es: string | null; en: string | null };
    place: { id: string };
  }[];
  missing: Issue[];
}

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let cityId: string;
let otherId: string;
let placeCategoryId: string;
let photoId: string;
const ids = {} as Record<keyof typeof EMAILS, string>;
const cookies = {} as Record<keyof typeof EMAILS, string>;

async function panelCookie(userId: string): Promise<string> {
  const { token } = await createSession(deps.db.db, { userId, staff: true, mfa: 'verified' });
  return `av_session=${token}`;
}

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  for (const slug of [CITY, OTHER]) await removeCityWithContent(migrator, slug);
  cityId = await createEmptyCity(migrator, CITY, 'active');
  otherId = await createEmptyCity(migrator, OTHER, 'active');
  // The API caches each city slug's tenant id; the cities were just created again.
  await resetRedis(deps);
  for (const [name, email] of Object.entries(EMAILS) as [keyof typeof EMAILS, string][]) {
    ids[name] = await createUser(migrator, { email });
  }
  await addMembership(migrator, cityId, ids.editor, 'editor');
  await addMembership(migrator, cityId, ids.admin, 'admin');
  await addMembership(migrator, cityId, ids.guide, 'guide');
  await addMembership(migrator, otherId, ids.otherEditor, 'editor');
  for (const name of Object.keys(EMAILS) as (keyof typeof EMAILS)[]) {
    cookies[name] = await panelCookie(ids[name]);
  }
  const [category] = await migrator.db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, 'place'), eq(categories.slug, 'viewpoint')));
  placeCategoryId = category?.id ?? '';
  const [photo] = await migrator.withTenant({ tenantId: cityId }, (tx) =>
    tx
      .insert(media)
      .values({
        tenantId: cityId,
        publicId: 'test/routes/photo',
        width: 1200,
        height: 800,
        format: 'jpg',
        bytes: 1_000,
        kind: 'illustration',
        credit: 'Prueba',
        license: 'own',
      })
      .returning({ id: media.id }),
  );
  photoId = photo?.id ?? '';
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  for (const slug of [CITY, OTHER]) await removeCityWithContent(migrator, slug);
  for (const email of Object.values(EMAILS)) await removeUser(migrator, email);
  await migrator.close();
  await closeDeps(deps);
});

function call(method: string, path: string, cookie?: string, body?: unknown) {
  const headers =
    method === 'GET' ? { cookie: cookie ?? '' } : writeHeaders(csrf, cookie ? [cookie] : []);
  return fetch(server.url(path), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const base = (city = CITY) => `/v1/${city}/admin/routes`;
const placesBase = `/v1/${CITY}/admin/places`;

async function expectOk<T>(res: Response, status = 200): Promise<T> {
  if (res.status !== status) {
    throw new Error(`expected ${String(status)}, got ${String(res.status)}: ${await res.text()}`);
  }
  return (await json<{ data: T }>(res)).data;
}

async function createRoute(name: string, extra: Record<string, unknown> = {}): Promise<Route> {
  return expectOk<Route>(
    await call('POST', base(), cookies.editor, { translations: { es: { name } }, ...extra }),
    201,
  );
}

const ROUTE_TEXTS = {
  es: { summary: 'Tres panaderías', description: 'Para madrugar' },
  en: { name: 'Pandebono route', summary: 'Three bakeries', description: 'For early birds' },
};

/** A stop (kind = 'stop') with what it needs to publish, published unless told otherwise. */
async function createStop(name: string, publish = true): Promise<string> {
  const stop = await expectOk<{ id: string }>(
    await call('POST', placesBase, cookies.editor, {
      kind: 'stop',
      categoryId: placeCategoryId,
      location: { lat: 3.45, lng: -76.53 },
      translations: {
        es: { name, summary: `Parada ${name}` },
        en: { name, summary: `Stop ${name}` },
      },
    }),
    201,
  );
  if (publish)
    await expectOk(await call('POST', `${placesBase}/${stop.id}/publish`, cookies.editor, {}));
  return stop.id;
}

const note = (text: string) => ({ es: `Pide ${text}`, en: `Order ${text}` });

/** A route with its texts and three published stops with notes, ready to publish. */
async function readyRoute(name: string): Promise<{ route: Route; stops: string[] }> {
  const route = await createRoute(name, {
    translations: { es: { name, ...ROUTE_TEXTS.es }, en: ROUTE_TEXTS.en },
  });
  const stops = [
    await createStop(`${name} uno`),
    await createStop(`${name} dos`),
    await createStop(`${name} tres`),
  ];
  const withStops = await expectOk<Route>(
    await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
      items: stops.map((placeId, index) => ({ placeId, note: note(String(index)) })),
    }),
  );
  return { route: withStops, stops };
}

describe('every endpoint answers 401, 403 and 404 (docs/05-permisos.md)', () => {
  let routeId: string;

  beforeAll(async () => {
    routeId = (await createRoute('Ruta de permisos')).id;
  }, SETUP_TIMEOUT_MS);

  const endpoints = (id: string): [string, string, unknown][] => [
    ['GET', '', undefined],
    ['POST', '', { translations: { es: { name: 'X' } } }],
    ['GET', `/${id}`, undefined],
    ['PATCH', `/${id}`, { mode: 'car' }],
    ['PUT', `/${id}/stops`, { items: [] }],
    ['POST', `/${id}/publish`, {}],
    ['POST', `/${id}/unpublish`, {}],
    ['POST', `/${id}/archive`, {}],
  ];

  it('answers 401 without a session', async () => {
    for (const [method, path, body] of endpoints(routeId)) {
      const res = await call(method, `${base()}${path}`, undefined, body);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('answers 403 to a user without a role in the city, and to a guide', async () => {
    for (const who of ['visitor', 'guide', 'otherEditor'] as const) {
      for (const [method, path, body] of endpoints(routeId)) {
        const res = await call(method, `${base()}${path}`, cookies[who], body);
        expect(res.status, `${who} ${method} ${path}`).toBe(403);
      }
    }
  });

  it('answers 404 to an editor asking, in their city, for a route of another', async () => {
    for (const [method, path, body] of endpoints(routeId).slice(2)) {
      const res = await call(method, `${base(OTHER)}${path}`, cookies.otherEditor, body);
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    expect((await call('GET', `${base()}/${UNKNOWN_ID}`, cookies.editor)).status).toBe(404);
  });

  it('lets the admin in as well', async () => {
    expect((await call('GET', `${base()}/${routeId}`, cookies.admin)).status).toBe(200);
  });
});

describe('drafts', () => {
  it('creates a draft with only the Spanish name, walking, and lists it', async () => {
    const route = await createRoute('Ruta del Pandebono');

    expect(route).toMatchObject({ slug: 'ruta-del-pandebono', status: 'draft', mode: 'walk' });
    expect(route.missing).toContainEqual({ path: 'stops', code: 'min_stops' });
    const list = await json<{ data: { id: string; name: string; stopCount: number }[] }>(
      await call('GET', `${base()}?q=pandebono`, cookies.editor),
    );
    expect(list.data.find((item) => item.id === route.id)).toMatchObject({
      name: 'Ruta del Pandebono',
      stopCount: 0,
    });
  });

  it('edits data, texts and an illustration as cover', async () => {
    const route = await createRoute('Ruta editable');
    const updated = await expectOk<Route & { cover: { kind: string } | null }>(
      await call('PATCH', `${base()}/${route.id}`, cookies.editor, {
        mode: 'mixed',
        distanceKm: 4.256,
        coverMediaId: photoId,
        translations: { en: { name: 'Editable route' } },
      }),
    );

    expect(updated).toMatchObject({ mode: 'mixed', distanceKm: 4.26 });
    expect(updated.cover?.kind).toBe('illustration');
  });

  it('refuses media of another city and a place of another city as a stop', async () => {
    const route = await createRoute('Ruta con referencias');

    const cover = await call('PATCH', `${base()}/${route.id}`, cookies.editor, {
      coverMediaId: UNKNOWN_ID,
    });
    const stops = await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
      items: [{ placeId: UNKNOWN_ID }],
    });

    expect(cover.status).toBe(400);
    expect(stops.status).toBe(400);
  });

  it('refuses the same place twice', async () => {
    const route = await createRoute('Ruta repetida');
    const stop = await createStop('Repetida', false);

    const res = await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
      items: [{ placeId: stop }, { placeId: stop }],
    });

    expect(res.status).toBe(400);
  });
});

describe('publishing (criterion: fewer than three stops, or an unpublished one, cannot publish)', () => {
  it('answers 422 with fewer than three stops', async () => {
    const { route, stops } = await readyRoute('Corta');
    await expectOk(
      await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
        items: stops.slice(0, 2).map((placeId) => ({ placeId })),
      }),
    );

    const res = await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {});

    expect(res.status).toBe(422);
    expect((await json<{ error: { details: Issue[] } }>(res)).error.details).toEqual([
      { path: 'stops', code: 'min_stops' },
    ]);
  });

  it('answers 422 with a stop that is not published', async () => {
    const { route, stops } = await readyRoute('Con borrador');
    const draft = await createStop('Borrador', false);
    await expectOk(
      await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
        items: [...stops.slice(0, 2), draft].map((placeId) => ({ placeId, note: note('x') })),
      }),
    );

    const res = await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {});

    expect(res.status).toBe(422);
    expect((await json<{ error: { details: Issue[] } }>(res)).error.details).toEqual([
      { path: 'stops.2', code: 'stop_not_published' },
    ]);
  });

  it('publishes a complete route, and a change that breaks the rule answers 422', async () => {
    const { route, stops } = await readyRoute('Completa');

    const published = await expectOk<Route>(
      await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {}),
    );
    const broken = await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
      items: stops.slice(0, 2).map((placeId) => ({ placeId })),
    });
    const after = await expectOk<Route>(await call('GET', `${base()}/${route.id}`, cookies.editor));

    expect(published.status).toBe('published');
    expect(broken.status).toBe(422);
    expect(after.stops).toHaveLength(3);
  });

  it('refuses to unpublish or archive a stop of a published route (D-052)', async () => {
    const { route, stops } = await readyRoute('Protegida');
    const [first = ''] = stops;
    await expectOk(await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {}));

    const unpublish = await call('POST', `${placesBase}/${first}/unpublish`, cookies.editor, {});
    const archive = await call('POST', `${placesBase}/${first}/archive`, cookies.editor, {});

    expect(unpublish.status).toBe(409);
    expect(archive.status).toBe(409);
  });

  it('moves between statuses as places do, and answers 409 from the wrong one', async () => {
    const route = await createRoute('Estados');

    const archived = await expectOk<Route>(
      await call('POST', `${base()}/${route.id}/archive`, cookies.editor, {}),
    );
    const again = await call('POST', `${base()}/${route.id}/archive`, cookies.editor, {});
    const draft = await expectOk<Route>(
      await call('POST', `${base()}/${route.id}/unpublish`, cookies.editor, {}),
    );

    expect(archived.status).toBe('archived');
    expect(again.status).toBe(409);
    expect(draft.status).toBe('draft');
  });
});

describe('reordering (criterion: saved and shown in GET /v1/{city}/routes/{slug})', () => {
  it('keeps the notes of the stops that move, and the public route follows the new order', async () => {
    const { route, stops } = await readyRoute('Reordenable');
    await expectOk(await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {}));
    const publicPath = `/v1/${CITY}/routes/${route.slug}`;
    const before = await json<{ data: { stops: { place: { slug: string } }[] } }>(
      await call('GET', publicPath),
    );
    const reversed = [...stops].reverse();

    const reordered = await expectOk<Route>(
      await call('PUT', `${base()}/${route.id}/stops`, cookies.editor, {
        items: reversed.map((placeId) => ({ placeId })),
      }),
    );
    const after = await json<{ data: { stops: { position: number; place: { slug: string } }[] } }>(
      await call('GET', publicPath),
    );

    expect(reordered.stops.map((stop) => stop.place.id)).toEqual(reversed);
    // Notes not sent stay as they were, with the stop that moved.
    expect(reordered.stops[0]?.note).toEqual(note('2'));
    expect(after.data.stops.map((stop) => stop.place.slug)).toEqual(
      [...before.data.stops.map((stop) => stop.place.slug)].reverse(),
    );
    expect(after.data.stops.map((stop) => stop.position)).toEqual([1, 2, 3]);
  });
});

describe('audit log', () => {
  it('records each write with its author', async () => {
    const { route } = await readyRoute('Auditada');
    await expectOk(await call('POST', `${base()}/${route.id}/publish`, cookies.editor, {}));

    const rows = await migrator.withTenant({ tenantId: cityId }, (tx) =>
      tx
        .select({ action: auditLog.action, actorId: auditLog.actorId })
        .from(auditLog)
        .where(eq(auditLog.entityId, route.id))
        .orderBy(asc(auditLog.createdAt)),
    );

    expect(rows.map((row) => row.action)).toEqual(['route.create', 'route.stops', 'route.publish']);
    expect(rows.every((row) => row.actorId === ids.editor)).toBe(true);
  });
});
