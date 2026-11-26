import { auditLog, categories, type DbClient, media, zones } from '@andavibe/db';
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

const CITY = 'test-panel-city';
const OTHER = 'test-panel-other';
const EMAILS = {
  editor: 'panel-editor@andavibe.test',
  admin: 'panel-admin@andavibe.test',
  otherEditor: 'panel-other-editor@andavibe.test',
  visitor: 'panel-visitor@andavibe.test',
  guide: 'panel-guide@andavibe.test',
  superadmin: 'panel-superadmin@andavibe.test',
} as const;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
// Setup writes many rows and, under the parallel packages of `pnpm test`, once ran past
// Vitest's 10-second hook limit. More room, as a precaution (sprint 2 closing).
const SETUP_TIMEOUT_MS = 30_000;

interface Issue {
  path: string;
  code: string;
}
interface Place {
  id: string;
  slug: string;
  status: string;
  publishedAt: string | null;
  translations: { es: Record<string, unknown> | null; en: Record<string, unknown> | null };
  media: { mediaId: string; isCover: boolean; position: number }[];
  missing: Issue[];
}

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let cityId: string;
let otherId: string;
let placeCategoryId: string;
let eventCategoryId: string;
let zoneId: string;
let otherZoneId: string;
const ids = {} as Record<keyof typeof EMAILS, string>;
const cookies = {} as Record<keyof typeof EMAILS, string>;
const photos = {} as { photo: string; drawing: string; otherCity: string };

async function addMedia(tenantId: string, publicId: string, kind: 'photo' | 'illustration') {
  const [row] = await migrator.withTenant({ tenantId }, (tx) =>
    tx
      .insert(media)
      .values({
        tenantId,
        publicId,
        width: 1200,
        height: 800,
        format: 'jpg',
        bytes: 1_000,
        kind,
        credit: 'Prueba',
        license: 'own',
      })
      .returning({ id: media.id }),
  );
  return row?.id ?? '';
}

async function addZone(tenantId: string, slug: string) {
  const [row] = await migrator.withTenant({ tenantId }, (tx) =>
    tx.insert(zones).values({ tenantId, slug, position: 1 }).returning({ id: zones.id }),
  );
  return row?.id ?? '';
}

async function categoryId(kind: 'place' | 'event', slug: string) {
  const [row] = await migrator.db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, kind), eq(categories.slug, slug)));
  return row?.id ?? '';
}

/** A session that already passed two-factor, so tests start inside the panel. */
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
  // The API caches each city slug's tenant id in Redis for 5 minutes. The city was just
  // created again with a new id, so an entry from an earlier run must go first.
  await resetRedis(deps);
  for (const [name, email] of Object.entries(EMAILS) as [keyof typeof EMAILS, string][]) {
    ids[name] = await createUser(migrator, { email, isSuperadmin: name === 'superadmin' });
  }
  await addMembership(migrator, cityId, ids.editor, 'editor');
  await addMembership(migrator, cityId, ids.admin, 'admin');
  await addMembership(migrator, cityId, ids.guide, 'guide');
  await addMembership(migrator, otherId, ids.otherEditor, 'editor');
  for (const name of Object.keys(EMAILS) as (keyof typeof EMAILS)[]) {
    cookies[name] = await panelCookie(ids[name]);
  }
  placeCategoryId = await categoryId('place', 'viewpoint');
  eventCategoryId = await categoryId('event', 'music');
  zoneId = await addZone(cityId, 'west');
  otherZoneId = await addZone(otherId, 'west');
  photos.photo = await addMedia(cityId, 'test/panel/photo', 'photo');
  photos.drawing = await addMedia(cityId, 'test/panel/drawing', 'illustration');
  photos.otherCity = await addMedia(otherId, 'test/panel/other', 'photo');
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

const base = (city = CITY) => `/v1/${city}/admin/places`;

async function createDraft(name: string, extra: Record<string, unknown> = {}): Promise<Place> {
  const res = await call('POST', base(), cookies.editor, {
    translations: { es: { name } },
    ...extra,
  });
  if (res.status !== 201) throw new Error(`create failed with ${String(res.status)}`);
  return (await json<{ data: Place }>(res)).data;
}

const COMPLETE_TEXTS = {
  es: { summary: 'Un mirador', whyGo: 'La vista', howToGet: 'En carro' },
  en: { name: 'Viewpoint', summary: 'A viewpoint', whyGo: 'The view', howToGet: 'By car' },
};

/** A draft with everything but the English texts and a real photo. */
async function almostReady(name: string): Promise<Place> {
  return createDraft(name, {
    categoryId: placeCategoryId,
    location: { lat: 3.43, lng: -76.56 },
    translations: { es: { name, ...COMPLETE_TEXTS.es } },
  });
}

describe('every endpoint answers 401, 403 and 404 (docs/05-permisos.md)', () => {
  let placeId: string;

  beforeAll(async () => {
    placeId = (await createDraft('Lugar de permisos')).id;
  }, SETUP_TIMEOUT_MS);

  const endpoints = (id: string): [string, string, unknown][] => [
    ['GET', '', undefined],
    ['POST', '', { translations: { es: { name: 'X' } } }],
    ['GET', `/${id}`, undefined],
    ['PATCH', `/${id}`, { isFree: true }],
    ['PUT', `/${id}/media`, { items: [] }],
    ['POST', `/${id}/publish`, {}],
    ['POST', `/${id}/unpublish`, {}],
    ['POST', `/${id}/archive`, {}],
  ];

  it('answers 401 without a session', async () => {
    for (const [method, path, body] of endpoints(placeId)) {
      const res = await call(method, `${base()}${path}`, undefined, body);
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });

  it('answers 403 to a user without a role in the city, and to a guide', async () => {
    for (const who of ['visitor', 'guide', 'otherEditor'] as const) {
      for (const [method, path, body] of endpoints(placeId)) {
        const res = await call(method, `${base()}${path}`, cookies[who], body);
        expect(res.status, `${who} ${method} ${path}`).toBe(403);
      }
    }
  });

  it('answers 404 to an editor asking, in their city, for a place of another (criterion)', async () => {
    for (const [method, path, body] of endpoints(placeId).slice(2)) {
      const res = await call(method, `${base(OTHER)}${path}`, cookies.otherEditor, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect((await json<{ error: { code: string } }>(res)).error.code).toBe('not_found');
    }
  });

  it('answers 404 to an id that does not exist and 400 to one that is not a uuid', async () => {
    expect((await call('GET', `${base()}/${UNKNOWN_ID}`, cookies.editor)).status).toBe(404);
    expect((await call('GET', `${base()}/not-an-id`, cookies.editor)).status).toBe(400);
  });

  it('lets the admin and the superadmin in as well', async () => {
    expect((await call('GET', base(), cookies.admin)).status).toBe(200);
    expect((await call('GET', `${base()}/${placeId}`, cookies.superadmin)).status).toBe(200);
  });

  it('rejects a write without the CSRF token', async () => {
    const res = await fetch(server.url(base()), {
      method: 'POST',
      headers: { cookie: cookies.editor, 'content-type': 'application/json' },
      body: JSON.stringify({ translations: { es: { name: 'X' } } }),
    });

    expect(res.status).toBe(403);
  });
});

describe('drafts (criterion: save incomplete and come back later)', () => {
  it('creates a draft with only the Spanish name and resumes it later', async () => {
    const draft = await createDraft('Mirador de Prueba');

    expect(draft).toMatchObject({ slug: 'mirador-de-prueba', status: 'draft', publishedAt: null });
    expect(draft.translations).toEqual({
      es: expect.objectContaining({ name: 'Mirador de Prueba', summary: null }) as unknown,
      en: null,
    });
    expect(draft.missing).toContainEqual({ path: 'translations.en.name', code: 'required' });

    const edit = await call('PATCH', `${base()}/${draft.id}`, cookies.editor, {
      translations: { es: { summary: 'Para ver el atardecer' } },
      isFree: true,
    });
    expect(edit.status).toBe(200);

    const later = await json<{ data: Place & { isFree: boolean } }>(
      await call('GET', `${base()}/${draft.id}`, cookies.editor),
    );
    expect(later.data.isFree).toBe(true);
    expect(later.data.translations.es).toMatchObject({
      name: 'Mirador de Prueba',
      summary: 'Para ver el atardecer',
    });
  });

  it('builds the slug from the name without accents and never repeats it', async () => {
    const first = await createDraft('Café La Ñapa');
    const second = await createDraft('Café la ñapa!');

    expect(first.slug).toBe('cafe-la-napa');
    expect(second.slug).toBe('cafe-la-napa-2');
    const taken = await call('PATCH', `${base()}/${second.id}`, cookies.editor, {
      slug: 'cafe-la-napa',
    });
    expect(taken.status).toBe(409);
    const renamed = await call('PATCH', `${base()}/${second.id}`, cookies.editor, {
      slug: 'la-napa',
    });
    expect((await json<{ data: Place }>(renamed)).data.slug).toBe('la-napa');
  });

  it('never takes status, tenantId or createdBy from the body (control 8)', async () => {
    for (const field of ['status', 'tenantId', 'createdBy']) {
      const res = await call('POST', base(), cookies.editor, {
        translations: { es: { name: 'Intruso' } },
        [field]: field === 'status' ? 'published' : otherId,
      });
      expect(res.status, field).toBe(400);
    }
    const patch = await call(
      'PATCH',
      `${base()}/${(await createDraft('Otro')).id}`,
      cookies.editor,
      {
        status: 'published',
      },
    );
    expect(patch.status).toBe(400);
  });

  it('refuses an event category, a zone of another city and English texts without a name', async () => {
    const res = await call('POST', base(), cookies.editor, {
      translations: { es: { name: 'Mal' } },
      categoryId: eventCategoryId,
      zoneId: otherZoneId,
    });
    expect(await json(res)).toMatchObject({
      error: {
        code: 'validation_failed',
        details: [
          { path: 'body.categoryId', code: 'invalid_reference' },
          { path: 'body.zoneId', code: 'invalid_reference' },
        ],
      },
    });

    const noName = await call('POST', base(), cookies.editor, {
      translations: { es: { name: 'Sin nombre en inglés' }, en: { summary: 'Only a summary' } },
    });
    expect(await json(noName)).toMatchObject({
      error: { details: [{ path: 'body.translations.en.name', code: 'required' }] },
    });
  });

  it('accepts a zone of the city', async () => {
    const res = await call('POST', base(), cookies.editor, {
      translations: { es: { name: 'Con zona' } },
      zoneId,
    });

    expect(res.status).toBe(201);
  });
});

describe('publishing (criterion: 422 says what is missing)', () => {
  it('answers 422 without English texts and without a real photo, and saves nothing', async () => {
    const place = await almostReady('Sin inglés');
    const res = await call('POST', `${base()}/${place.id}/publish`, cookies.editor);
    const body = await json<{ error: { code: string; details: Issue[] } }>(res);

    expect(res.status).toBe(422);
    expect(body.error.code).toBe('not_publishable');
    expect(body.error.details).toEqual([
      { path: 'translations.en.name', code: 'required' },
      { path: 'translations.en.summary', code: 'required' },
      { path: 'translations.en.whyGo', code: 'required' },
      { path: 'translations.en.howToGet', code: 'required' },
      { path: 'media.cover', code: 'real_photo_required' },
    ]);
    const after = await json<{ data: Place }>(
      await call('GET', `${base()}/${place.id}`, cookies.editor),
    );
    expect(after.data.status).toBe('draft');
  });

  it('refuses an illustration as the cover', async () => {
    const place = await almostReady('Con dibujo');
    await call('PATCH', `${base()}/${place.id}`, cookies.editor, {
      translations: { en: COMPLETE_TEXTS.en },
    });
    await call('PUT', `${base()}/${place.id}/media`, cookies.editor, {
      items: [{ mediaId: photos.drawing, isCover: true }],
    });
    const res = await call('POST', `${base()}/${place.id}/publish`, cookies.editor);

    expect(res.status).toBe(422);
    expect((await json<{ error: { details: Issue[] } }>(res)).error.details).toEqual([
      { path: 'media.cover', code: 'real_photo_required' },
    ]);
  });

  it('publishes a complete place, then guards it, unpublishes and archives it', async () => {
    const place = await almostReady('Completo');
    await call('PATCH', `${base()}/${place.id}`, cookies.editor, {
      translations: { en: COMPLETE_TEXTS.en },
    });
    const withPhotos = await call('PUT', `${base()}/${place.id}/media`, cookies.editor, {
      items: [{ mediaId: photos.drawing }, { mediaId: photos.photo, isCover: true }],
    });
    expect((await json<{ data: Place }>(withPhotos)).data.media).toEqual([
      expect.objectContaining({ mediaId: photos.drawing, isCover: false, position: 0 }),
      expect.objectContaining({ mediaId: photos.photo, isCover: true, position: 1 }),
    ]);

    const published = await call('POST', `${base()}/${place.id}/publish`, cookies.editor);
    const data = (await json<{ data: Place }>(published)).data;
    expect(published.status).toBe(200);
    expect(data).toMatchObject({ status: 'published', missing: [] });
    expect(data.publishedAt).not.toBeNull();
    expect((await fetch(server.url(`/v1/${CITY}/places/${place.slug}`))).status).toBe(200);

    // Published: the rule still holds on every change, and the slug is fixed.
    const breaking = await call('PATCH', `${base()}/${place.id}`, cookies.editor, {
      translations: { en: { summary: '' } },
    });
    expect(breaking.status).toBe(422);
    expect(
      (await call('PATCH', `${base()}/${place.id}`, cookies.editor, { slug: 'nuevo' })).status,
    ).toBe(409);
    expect((await call('POST', `${base()}/${place.id}/publish`, cookies.editor)).status).toBe(409);

    const unpublished = await call('POST', `${base()}/${place.id}/unpublish`, cookies.editor);
    expect((await json<{ data: Place }>(unpublished)).data.status).toBe('draft');
    const archived = await call('POST', `${base()}/${place.id}/archive`, cookies.editor);
    expect((await json<{ data: Place }>(archived)).data.status).toBe('archived');
    expect((await call('POST', `${base()}/${place.id}/archive`, cookies.editor)).status).toBe(409);
    expect((await call('POST', `${base()}/${place.id}/publish`, cookies.editor)).status).toBe(409);
    const restored = await call('POST', `${base()}/${place.id}/unpublish`, cookies.editor);
    expect((await json<{ data: Place }>(restored)).data).toMatchObject({
      status: 'draft',
      publishedAt: data.publishedAt,
    });
  });

  it('refuses photos of another city and two covers', async () => {
    const place = await createDraft('Fotos ajenas');
    const foreign = await call('PUT', `${base()}/${place.id}/media`, cookies.editor, {
      items: [{ mediaId: photos.otherCity }],
    });
    const twoCovers = await call('PUT', `${base()}/${place.id}/media`, cookies.editor, {
      items: [
        { mediaId: photos.photo, isCover: true },
        { mediaId: photos.drawing, isCover: true },
      ],
    });

    expect(await json(foreign)).toMatchObject({
      error: { details: [{ path: 'body.items.0.mediaId', code: 'invalid_reference' }] },
    });
    expect(twoCovers.status).toBe(400);
  });
});

describe('audit log (criterion: every change with author and date)', () => {
  it('records each write of the panel in the same city', async () => {
    const place = await almostReady('Auditado');
    await call('PATCH', `${base()}/${place.id}`, cookies.admin, {
      translations: { en: COMPLETE_TEXTS.en },
    });
    await call('PUT', `${base()}/${place.id}/media`, cookies.editor, {
      items: [{ mediaId: photos.photo, isCover: true }],
    });
    await call('POST', `${base()}/${place.id}/publish`, cookies.admin);
    await call('POST', `${base()}/${place.id}/unpublish`, cookies.editor);
    await call('POST', `${base()}/${place.id}/archive`, cookies.editor);
    // A refused write leaves nothing behind.
    await call('POST', `${base()}/${place.id}/archive`, cookies.editor);

    const rows = await migrator.withTenant({ tenantId: cityId }, (tx) =>
      tx
        .select()
        .from(auditLog)
        .where(eq(auditLog.entityId, place.id))
        .orderBy(asc(auditLog.createdAt), asc(auditLog.id)),
    );
    expect(rows.map((row) => [row.action, row.actorId])).toEqual([
      ['place.create', ids.editor],
      ['place.update', ids.admin],
      ['place.media', ids.editor],
      ['place.publish', ids.admin],
      ['place.unpublish', ids.editor],
      ['place.archive', ids.editor],
    ]);
    for (const row of rows) {
      expect(row.tenantId).toBe(cityId);
      expect(row.createdAt).toBeInstanceOf(Date);
    }
    expect(rows[0]?.changes).toMatchObject({ translations: { es: { name: 'Auditado' } } });
  });
});

describe('GET /v1/{city}/admin/places', () => {
  it('lists every status, filters by status and name, and pages with a cursor', async () => {
    const draft = await createDraft('Zoológico de Prueba');
    const all = await json<{ data: { id: string; status: string }[] }>(
      await call('GET', `${base()}?limit=50`, cookies.editor),
    );
    const statuses = new Set(all.data.map((place) => place.status));
    expect(statuses.has('draft')).toBe(true);
    expect(statuses.has('archived')).toBe(true);
    expect(all.data[0]?.id).toBe(draft.id);

    const archived = await json<{ data: { status: string }[] }>(
      await call('GET', `${base()}?status=archived`, cookies.editor),
    );
    expect(archived.data.every((place) => place.status === 'archived')).toBe(true);

    const found = await json<{ data: { name: string }[] }>(
      await call('GET', `${base()}?q=zoológico`, cookies.editor),
    );
    expect(found.data.map((place) => place.name)).toEqual(['Zoológico de Prueba']);
    const literal = await json<{ data: unknown[] }>(
      await call('GET', `${base()}?q=%25`, cookies.editor),
    );
    expect(literal.data).toEqual([]);

    const first = await json<{ data: { id: string }[]; page: { nextCursor: string } }>(
      await call('GET', `${base()}?limit=2`, cookies.editor),
    );
    const second = await json<{ data: { id: string }[] }>(
      await call('GET', `${base()}?limit=2&cursor=${first.page.nextCursor}`, cookies.editor),
    );
    expect(first.data).toHaveLength(2);
    expect(second.data[0]?.id).not.toBe(first.data[1]?.id);
    expect(all.data.map((place) => place.id).slice(0, 4)).toEqual(
      [...first.data, ...second.data].map((place) => place.id),
    );
  });

  it('never shows places of another city', async () => {
    const res = await json<{ data: unknown[] }>(
      await call('GET', base(OTHER), cookies.otherEditor),
    );

    expect(res.data).toEqual([]);
  });
});

describe('creating the same name at once', () => {
  it('gives every editor a 201 with its own slug', async () => {
    const results = await Promise.all(
      [cookies.editor, cookies.admin, cookies.editor, cookies.admin, cookies.superadmin].map(
        (cookie) => call('POST', base(), cookie, { translations: { es: { name: 'Carrera' } } }),
      ),
    );

    expect(results.map((res) => res.status)).toEqual([201, 201, 201, 201, 201]);
    const slugs = await Promise.all(
      results.map(async (res) => (await json<{ data: Place }>(res)).data.slug),
    );
    expect(new Set(slugs).size).toBe(5);
    expect([...slugs].sort()).toEqual([
      'carrera',
      'carrera-2',
      'carrera-3',
      'carrera-4',
      'carrera-5',
    ]);
  });
});

describe('getaways and stops (D-052, D-053)', () => {
  const GETAWAY_TEXTS = { summary: 'Viento y agua', howToGet: 'En carro', whatToDo: 'Kitesurf' };

  it('creates a getaway, which has its own publish rule', async () => {
    const getaway = await createDraft('Lago Calima', {
      kind: 'getaway',
      categoryId: placeCategoryId,
      location: { lat: 3.88, lng: -76.52 },
      translations: {
        es: { name: 'Lago Calima', ...GETAWAY_TEXTS },
        en: { name: 'Lake Calima', ...GETAWAY_TEXTS },
      },
    });
    await call('PUT', `${base()}/${getaway.id}/media`, cookies.editor, {
      items: [{ mediaId: photos.photo, isCover: true }],
    });

    const early = await call('POST', `${base()}/${getaway.id}/publish`, cookies.editor, {});
    const issues = (await json<{ error: { details: Issue[] } }>(early)).error.details;
    await call('PATCH', `${base()}/${getaway.id}`, cookies.editor, { travelMinutes: 90 });
    const published = await call('POST', `${base()}/${getaway.id}/publish`, cookies.editor, {});

    expect(getaway).toMatchObject({ kind: 'getaway' });
    expect(early.status).toBe(422);
    // "Why go" is not asked of a getaway.
    expect(issues).toEqual([{ path: 'travelMinutes', code: 'required' }]);
    expect(published.status).toBe(200);
  });

  it('keeps the time from the city for getaways only', async () => {
    const place = await createDraft('Sin viaje');

    const onCreate = await call('POST', base(), cookies.editor, {
      translations: { es: { name: 'Con viaje' } },
      travelMinutes: 30,
    });
    const onUpdate = await call('PATCH', `${base()}/${place.id}`, cookies.editor, {
      travelMinutes: 30,
    });

    expect(onCreate.status).toBe(400);
    expect(onUpdate.status).toBe(400);
  });

  it('lists getaways apart from places', async () => {
    const getaway = await createDraft('Escapada listada', { kind: 'getaway' });

    const getaways = await json<{ data: { id: string; name: string }[] }>(
      await call('GET', `${base()}?kind=getaway`, cookies.editor),
    );
    const placesOnly = await json<{ data: { id: string }[] }>(
      await call('GET', `${base()}?kind=place`, cookies.editor),
    );

    // The list shows the Spanish name, not the slug.
    expect(getaways.data.find((item) => item.id === getaway.id)?.name).toBe('Escapada listada');
    expect(placesOnly.data.map((item) => item.id)).not.toContain(getaway.id);
  });
});
