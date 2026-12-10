import { categories, type DbClient, media } from '@andavibe/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
import { contentVersionKey } from '../../lib/content-version';
import { MemoryWebCache } from '../../lib/web-cache';
import { createSession } from '../../lib/sessions';

// Task 12 of sprint 2: publishing invalidates the public cache in Redis (D-043), and since
// sprint 4 the page cache of the web (D-071).

const CITY = 'test-cache-city';
const OTHER = 'test-cache-other';
const EMAIL = 'cache-editor@andavibe.test';
const TEXTS = {
  es: { summary: 'Un mirador', whyGo: 'La vista', howToGet: 'En carro' },
  en: { name: 'Lookout', summary: 'A lookout', whyGo: 'The view', howToGet: 'By car' },
};

let deps: AppDeps;
let migrator: DbClient;
let server: RunningServer;
let csrf: CsrfPair;
let cookie: string;
let categoryId: string;
let photoId: string;
const webCache = new MemoryWebCache();

beforeAll(async () => {
  deps = createTestDeps({ webCache });
  migrator = createMigrator();
  for (const slug of [CITY, OTHER]) await removeCityWithContent(migrator, slug);
  const cityId = await createEmptyCity(migrator, CITY, 'active');
  await createEmptyCity(migrator, OTHER, 'active');
  const userId = await createUser(migrator, { email: EMAIL });
  await addMembership(migrator, cityId, userId, 'editor');
  cookie = `av_session=${(await createSession(deps.db.db, { userId, staff: true, mfa: 'verified' })).token}`;
  const [category] = await migrator.db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.kind, 'place'), eq(categories.slug, 'viewpoint')));
  categoryId = category?.id ?? '';
  const [photo] = await migrator.withTenant({ tenantId: cityId }, (tx) =>
    tx
      .insert(media)
      .values({
        tenantId: cityId,
        publicId: 'test/cache/photo',
        width: 800,
        height: 600,
        format: 'jpg',
        bytes: 1_000,
        kind: 'photo',
        credit: 'Prueba',
        license: 'own',
      })
      .returning({ id: media.id }),
  );
  photoId = photo?.id ?? '';
  await resetRedis(deps);
  server = await startServer(createApp(deps));
  csrf = await getCsrf(server);
});

afterAll(async () => {
  await server.close();
  for (const slug of [CITY, OTHER]) await removeCityWithContent(migrator, slug);
  await removeUser(migrator, EMAIL);
  await migrator.close();
  await closeDeps(deps);
});

function panel(method: string, path: string, body?: unknown) {
  return fetch(server.url(`/v1/${CITY}/admin/places${path}`), {
    method,
    headers: writeHeaders(csrf, [cookie]),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function read(path: string) {
  const res = await fetch(server.url(path));
  return {
    status: res.status,
    cache: res.headers.get('x-cache'),
    body: await res.json(),
  };
}

const slugsIn = (body: unknown) => (body as { data: { slug: string }[] }).data.map((p) => p.slug);

/** A complete draft, ready to publish. */
async function readyDraft(name: string): Promise<{ id: string; slug: string }> {
  const res = await panel('POST', '', {
    translations: { es: { name, ...TEXTS.es }, en: TEXTS.en },
    categoryId,
    location: { lat: 3.43, lng: -76.56 },
  });
  const { data } = (await res.json()) as { data: { id: string; slug: string } };
  await panel('PUT', `/${data.id}/media`, { items: [{ mediaId: photoId, isCover: true }] });
  return data;
}

describe('public cache after panel changes (D-043)', () => {
  it('shows a newly published place in the list at once', async () => {
    const place = await readyDraft('Mirador Nuevo');
    expect(slugsIn((await read(`/v1/${CITY}/places`)).body)).not.toContain(place.slug);
    expect((await read(`/v1/${CITY}/places`)).cache).toBe('HIT');

    await panel('POST', `/${place.id}/publish`);
    const after = await read(`/v1/${CITY}/places`);

    expect(after.cache).toBe('MISS');
    expect(slugsIn(after.body)).toContain(place.slug);
    expect((await read(`/v1/${CITY}/places`)).cache).toBe('HIT');
  });

  it('shows an edit of a published place in its page, in both languages', async () => {
    const place = await readyDraft('Mirador Editado');
    await panel('POST', `/${place.id}/publish`);
    await read(`/v1/${CITY}/places/${place.slug}?locale=en`);
    expect((await read(`/v1/${CITY}/places/${place.slug}?locale=en`)).cache).toBe('HIT');

    await panel('PATCH', `/${place.id}`, { translations: { en: { whyGo: 'The sunset' } } });
    const page = await read(`/v1/${CITY}/places/${place.slug}?locale=en`);

    expect(page.cache).toBe('MISS');
    expect(page.body).toMatchObject({ data: { whyGo: 'The sunset' } });
  });

  it('takes an unpublished or archived place out of the list and its page', async () => {
    const place = await readyDraft('Mirador Retirado');
    await panel('POST', `/${place.id}/publish`);
    expect((await read(`/v1/${CITY}/places/${place.slug}`)).status).toBe(200);

    await panel('POST', `/${place.id}/archive`);

    expect((await read(`/v1/${CITY}/places/${place.slug}`)).status).toBe(404);
    expect(slugsIn((await read(`/v1/${CITY}/places`)).body)).not.toContain(place.slug);
  });

  it('also leaves route reads behind, since their pages show their stops', async () => {
    await read(`/v1/${CITY}/routes`);
    expect((await read(`/v1/${CITY}/routes`)).cache).toBe('HIT');

    await panel('POST', `/${(await readyDraft('Parada')).id}/publish`);

    expect((await read(`/v1/${CITY}/routes`)).cache).toBe('MISS');
  });

  it('does not touch the cache when only a draft changes', async () => {
    const draft = await readyDraft('Borrador Quieto');
    await read(`/v1/${CITY}/places`);
    const before = await deps.redis.get(contentVersionKey(CITY));

    await panel('PATCH', `/${draft.id}`, { isFree: true });

    expect(await deps.redis.get(contentVersionKey(CITY))).toBe(before);
    expect((await read(`/v1/${CITY}/places`)).cache).toBe('HIT');
  });

  it('never touches the cache of another city', async () => {
    await read(`/v1/${OTHER}/places`);

    await panel('POST', `/${(await readyDraft('Solo Aquí')).id}/publish`);

    expect((await read(`/v1/${OTHER}/places`)).cache).toBe('HIT');
  });
});

describe('web page cache after panel changes (D-071)', () => {
  it('expires the content of the city when a place is published, edited or archived', async () => {
    const place = await readyDraft('Mirador Web');
    webCache.calls.length = 0;

    await panel('POST', `/${place.id}/publish`);
    await panel('PATCH', `/${place.id}`, { isFree: true });
    await panel('POST', `/${place.id}/archive`);

    expect(webCache.calls).toEqual([[`${CITY}:content`], [`${CITY}:content`], [`${CITY}:content`]]);
  });

  it('leaves the web alone when only a draft changes', async () => {
    const draft = await readyDraft('Borrador Web');
    webCache.calls.length = 0;

    await panel('PATCH', `/${draft.id}`, { isFree: true });

    expect(webCache.calls).toEqual([]);
  });
});
