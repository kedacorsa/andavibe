import { auditLog, type DbClient, media } from '@andavibe/db';
import { MAX_MEDIA_BYTES } from '@andavibe/shared';
import { eq } from 'drizzle-orm';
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
import { MemoryMediaStore, type StoredImage } from '../../lib/cloudinary';
import { contentVersion } from '../../lib/content-version';
import { MemoryWebCache } from '../../lib/web-cache';
import { createSession } from '../../lib/sessions';

const CITY = 'test-media-city';
const OTHER = 'test-media-other';
const FOLDER = `andavibe/${CITY}`;
const EMAILS = {
  editor: 'media-editor@andavibe.test',
  secondEditor: 'media-second-editor@andavibe.test',
  admin: 'media-admin@andavibe.test',
  otherEditor: 'media-other-editor@andavibe.test',
  visitor: 'media-visitor@andavibe.test',
  guide: 'media-guide@andavibe.test',
} as const;
const JPG: StoredImage = {
  resourceType: 'image',
  format: 'jpg',
  bytes: 2_000_000,
  width: 1600,
  height: 1067,
};

interface Item {
  id: string;
  publicId: string;
  format: string;
  bytes: number;
  width: number;
  credit: string;
}
interface ErrorBody {
  error: { code: string; details: { path: string; code: string }[] };
}

const store = new MemoryMediaStore();
let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let cityId: string;
const ids = {} as Record<keyof typeof EMAILS, string>;
const cookies = {} as Record<keyof typeof EMAILS, string>;

beforeAll(async () => {
  deps = createTestDeps({ media: store });
  migrator = createMigrator();
  for (const slug of [CITY, OTHER]) await removeCityWithContent(migrator, slug);
  cityId = await createEmptyCity(migrator, CITY, 'active');
  const otherId = await createEmptyCity(migrator, OTHER, 'active');
  for (const [name, email] of Object.entries(EMAILS) as [keyof typeof EMAILS, string][]) {
    ids[name] = await createUser(migrator, { email });
    const { token } = await createSession(deps.db.db, {
      userId: ids[name],
      staff: true,
      mfa: 'verified',
    });
    cookies[name] = `av_session=${token}`;
  }
  await addMembership(migrator, cityId, ids.editor, 'editor');
  await addMembership(migrator, cityId, ids.secondEditor, 'editor');
  await addMembership(migrator, cityId, ids.admin, 'admin');
  await addMembership(migrator, cityId, ids.guide, 'guide');
  await addMembership(migrator, otherId, ids.otherEditor, 'editor');
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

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

const base = (city = CITY) => `/v1/${city}/admin/media`;
const credits = {
  kind: 'photo',
  credit: 'Ana Gómez',
  license: 'cc-by',
  altEs: 'Vista de la ciudad desde Cristo Rey',
  altEn: 'View of the city from Cristo Rey',
};

/** Pretends the browser uploaded this file to Cloudinary, then registers it. */
function upload(
  name: string,
  image: StoredImage,
  fields: Record<string, unknown> = credits,
  cookie = cookies.editor,
) {
  const publicId = `${FOLDER}/${name}`;
  store.put(publicId, image);
  return call('POST', base(), cookie, { publicId, ...fields });
}

async function library(cookie = cookies.editor, city = CITY): Promise<Item[]> {
  return ((await (await call('GET', base(city), cookie)).json()) as { data: Item[] }).data;
}

describe('every endpoint answers 401 and 403 (docs/05-permisos.md)', () => {
  const endpoints: [string, string, unknown][] = [
    ['POST', '/sign', {}],
    ['POST', '', { publicId: `${FOLDER}/x`, ...credits }],
    ['GET', '', undefined],
  ];

  it('answers 401 without a session', async () => {
    for (const [method, path, body] of endpoints) {
      expect((await call(method, `${base()}${path}`, undefined, body)).status).toBe(401);
    }
  });

  it('answers 403 to a user without a role in the city, and to a guide', async () => {
    for (const who of ['visitor', 'guide', 'otherEditor'] as const) {
      for (const [method, path, body] of endpoints) {
        const res = await call(method, `${base()}${path}`, cookies[who], body);
        expect(res.status, `${who} ${method} ${path}`).toBe(403);
      }
    }
  });
});

describe('POST /v1/{city}/admin/media/sign', () => {
  it('signs a direct upload into the city folder, for jpg, png and webp only', async () => {
    const res = await call('POST', `${base()}/sign`, cookies.editor);
    const { data } = (await res.json()) as { data: Record<string, unknown> };

    expect(res.status).toBe(200);
    expect(data).toMatchObject({ folder: FOLDER, allowedFormats: 'jpg,png,webp' });
    expect(data.signature).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('POST /v1/{city}/admin/media', () => {
  it('registers an image with what Cloudinary says about it, not the browser', async () => {
    const res = await upload('cristo-rey', JPG, { ...credits, width: 1, format: 'gif' });

    // Fields outside the schema are rejected, not read (control 8).
    expect(res.status).toBe(400);
    const ok = await upload('cristo-rey', JPG);
    const { data } = (await ok.json()) as { data: Item };
    expect(ok.status).toBe(201);
    expect(data).toMatchObject({
      format: 'jpg',
      bytes: 2_000_000,
      width: 1600,
      credit: 'Ana Gómez',
    });
    expect((await library()).map((item) => item.publicId)).toContain(`${FOLDER}/cristo-rey`);

    const audit = await migrator.withTenant({ tenantId: cityId }, (tx) =>
      tx.select().from(auditLog).where(eq(auditLog.entityId, data.id)),
    );
    expect(audit).toMatchObject([{ action: 'media.create', actorId: ids.editor }]);
  });

  it('refuses a PDF and deletes it from Cloudinary (criterion)', async () => {
    const res = await upload('menu', { ...JPG, format: 'pdf' });

    expect(res.status).toBe(400);
    expect(((await res.json()) as ErrorBody).error.details).toEqual([
      { path: 'body.publicId', code: 'unsupported_format' },
    ]);
    expect(store.destroyed).toContain(`${FOLDER}/menu`);
    expect((await library()).map((item) => item.publicId)).not.toContain(`${FOLDER}/menu`);
  });

  it('refuses a video uploaded under an allowed extension', async () => {
    const res = await upload('clip', { ...JPG, resourceType: 'video', format: 'webp' });

    expect(((await res.json()) as ErrorBody).error.details[0]?.code).toBe('unsupported_format');
  });

  it('refuses an image over 10 MB and deletes it (criterion)', async () => {
    const atLimit = await upload('just-fits', { ...JPG, bytes: MAX_MEDIA_BYTES });
    const tooBig = await upload('too-big', { ...JPG, bytes: MAX_MEDIA_BYTES + 1 });

    expect(atLimit.status).toBe(201);
    expect(tooBig.status).toBe(400);
    expect(((await tooBig.json()) as ErrorBody).error.details).toEqual([
      { path: 'body.publicId', code: 'file_too_large' },
    ]);
    expect(store.destroyed).toContain(`${FOLDER}/too-big`);
  });

  it('never stores an image without credit, license or alternative text (criterion)', async () => {
    const cases: [string, Record<string, unknown>, string][] = [
      // Everything else is right, so each case fails only for what it lacks.
      ['no-credit', { ...credits, credit: undefined }, 'body.credit'],
      ['blank-credit', { ...credits, credit: '   ' }, 'body.credit'],
      ['no-license', { ...credits, license: undefined }, 'body.license'],
      ['bad-license', { ...credits, license: 'all-rights-reserved' }, 'body.license'],
      // Alternative text in both languages, never blank (D-048).
      ['no-alt', { ...credits, altEs: undefined, altEn: undefined }, 'body.altEs'],
      ['no-english-alt', { ...credits, altEn: undefined }, 'body.altEn'],
      ['blank-alt', { ...credits, altEs: '  ' }, 'body.altEs'],
    ];
    for (const [name, fields, path] of cases) {
      const res = await upload(name, JPG, fields);
      const body = (await res.json()) as ErrorBody;
      expect(res.status, name).toBe(400);
      expect(
        body.error.details.map((detail) => detail.path),
        name,
      ).toContain(path);
    }
    const saved = await migrator.withTenant({ tenantId: cityId }, (tx) =>
      tx.select({ publicId: media.publicId }).from(media),
    );
    for (const [name] of cases) {
      expect(saved.map((row) => row.publicId)).not.toContain(`${FOLDER}/${name}`);
    }
  });

  it('refuses an image of another city folder, or one never uploaded', async () => {
    store.put(`andavibe/${OTHER}/theirs`, JPG);
    const foreign = await call('POST', base(), cookies.editor, {
      publicId: `andavibe/${OTHER}/theirs`,
      ...credits,
    });
    const missing = await call('POST', base(), cookies.editor, {
      publicId: `${FOLDER}/never-uploaded`,
      ...credits,
    });

    expect(((await foreign.json()) as ErrorBody).error.details[0]?.code).toBe(
      'outside_city_folder',
    );
    expect(((await missing.json()) as ErrorBody).error.details[0]?.code).toBe('not_uploaded');
    expect(store.destroyed).not.toContain(`andavibe/${OTHER}/theirs`);
  });

  it('answers 409 to an image registered twice', async () => {
    expect((await upload('twice', JPG)).status).toBe(201);
    const again = await upload('twice', JPG);

    expect(again.status).toBe(409);
    expect(((await again.json()) as ErrorBody).error.code).toBe('conflict');
  });
});

describe('GET /v1/{city}/admin/media', () => {
  it('pages the library newest first and never shows another city', async () => {
    await upload('page-a', JPG);
    await upload('page-b', JPG);
    const first = (await (await call('GET', `${base()}?limit=1`, cookies.editor)).json()) as {
      data: Item[];
      page: { nextCursor: string };
    };
    const second = (await (
      await call('GET', `${base()}?limit=1&cursor=${first.page.nextCursor}`, cookies.editor)
    ).json()) as { data: Item[] };

    expect(first.data[0]?.publicId).toBe(`${FOLDER}/page-b`);
    expect(second.data[0]?.publicId).toBe(`${FOLDER}/page-a`);
    expect(await library(cookies.otherEditor, OTHER)).toEqual([]);
  });
});

describe('PATCH and DELETE /v1/{city}/admin/media/{id}', () => {
  async function uploaded(name: string, cookie = cookies.editor): Promise<Item> {
    const res = await upload(name, JPG, credits, cookie);
    if (res.status !== 201) throw new Error(`upload failed with ${String(res.status)}`);
    return ((await res.json()) as { data: Item }).data;
  }

  it('answers 401, 403 and 404 like every write', async () => {
    const item = await uploaded('permisos-edicion');
    const endpoints: [string, unknown][] = [
      ['PATCH', { credit: 'Otra' }],
      ['DELETE', undefined],
    ];
    for (const [method, body] of endpoints) {
      expect((await call(method, `${base()}/${item.id}`, undefined, body)).status).toBe(401);
      for (const who of ['visitor', 'guide', 'otherEditor'] as const) {
        const res = await call(method, `${base()}/${item.id}`, cookies[who], body);
        expect(res.status, `${who} ${method}`).toBe(403);
      }
      const other = await call(method, `${base(OTHER)}/${item.id}`, cookies.otherEditor, body);
      expect(other.status, `other city ${method}`).toBe(404);
    }
  });

  it('edits credit, license and alternative text, and never empties them', async () => {
    const item = await uploaded('editable');

    const edited = await call('PATCH', `${base()}/${item.id}`, cookies.secondEditor, {
      credit: 'Luis Pérez',
      license: 'cc-by',
      altEn: 'Christ the King at dusk',
    });
    const emptied = await call('PATCH', `${base()}/${item.id}`, cookies.editor, { altEs: ' ' });

    expect(edited.status).toBe(200);
    expect(((await edited.json()) as { data: Item & { license: string } }).data).toMatchObject({
      credit: 'Luis Pérez',
      license: 'cc-by',
    });
    expect(emptied.status).toBe(400);
  });

  it('lets an editor delete only their own images; the admin deletes any', async () => {
    const mine = await uploaded('propia');
    const theirs = await uploaded('ajena', cookies.secondEditor);

    const forbidden = await call('DELETE', `${base()}/${theirs.id}`, cookies.editor);
    const own = await call('DELETE', `${base()}/${mine.id}`, cookies.editor);
    const byAdmin = await call('DELETE', `${base()}/${theirs.id}`, cookies.admin);

    expect(forbidden.status).toBe(403);
    expect(own.status).toBe(204);
    expect(byAdmin.status).toBe(204);
    expect(store.destroyed).toEqual(expect.arrayContaining([mine.publicId, theirs.publicId]));
    const left = (await library()).map((item) => item.id);
    expect(left).not.toContain(mine.id);
    expect(left).not.toContain(theirs.id);
  });

  it('expires the city content after editing an image in use, and not an unused one', async () => {
    const cache = deps.webCache;
    if (!(cache instanceof MemoryWebCache)) throw new Error('expected the memory web cache');
    const used = await uploaded('credito-en-uso');
    const unused = await uploaded('credito-sin-uso');
    const place = await call('POST', `/v1/${CITY}/admin/places`, cookies.editor, {
      translations: { es: { name: 'Con foto editada' } },
    });
    const { data } = (await place.json()) as { data: { id: string } };
    await call('PUT', `/v1/${CITY}/admin/places/${data.id}/media`, cookies.editor, {
      items: [{ mediaId: used.id, isCover: true }],
    });

    const before = { version: await contentVersion(deps, CITY), calls: cache.calls.length };
    await call('PATCH', `${base()}/${unused.id}`, cookies.editor, { credit: 'Nadie la usa' });
    expect(await contentVersion(deps, CITY)).toBe(before.version);
    expect(cache.calls).toHaveLength(before.calls);

    const res = await call('PATCH', `${base()}/${used.id}`, cookies.editor, {
      credit: 'Ana Gómez',
      altEs: 'La fachada al atardecer',
    });

    expect(res.status).toBe(200);
    expect(await contentVersion(deps, CITY)).not.toBe(before.version);
    expect(cache.calls.at(-1)).toEqual([`${CITY}:content`]);
  });

  it('refuses to delete an image in use', async () => {
    const item = await uploaded('en-uso');
    const place = await call('POST', `/v1/${CITY}/admin/places`, cookies.editor, {
      translations: { es: { name: 'Con foto' } },
    });
    const { data } = (await place.json()) as { data: { id: string } };
    await call('PUT', `/v1/${CITY}/admin/places/${data.id}/media`, cookies.editor, {
      items: [{ mediaId: item.id, isCover: true }],
    });

    const res = await call('DELETE', `${base()}/${item.id}`, cookies.admin);

    expect(res.status).toBe(409);
  });
});
