import { adminAuditLog, categories } from '@andavibe/db';
import { VERDE_PACIFICO } from '@andavibe/shared';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { removeCityWithContent } from '../../../tests/content';
import { addMembership } from '../../../tests/fixtures';
import { resetRedis } from '../../../tests/helpers';
import { dataOf, type PanelContext, setupPanel } from '../../../tests/panel';

// Superadmin endpoints under /v1/admin (docs/03-api.md, "Superadmin").

const CITY = 'test-platform-city';
const OTHER = 'test-platform-other';
const NEW_CITY = 'test-platform-new';
const CATEGORY_SLUGS = ['test-platform-bakery', 'test-platform-taken'];
const PEOPLE = {
  superadmin: { email: 'platform-superadmin@andavibe.test', isSuperadmin: true },
  admin: { email: 'platform-admin@andavibe.test', role: 'admin' },
} as const;
const SETUP_TIMEOUT_MS = 30_000;

interface City {
  id: string;
  slug: string;
  status: string;
}

let ctx: PanelContext<keyof typeof PEOPLE>;

const newCity = (slug: string) => ({
  slug,
  name: 'Ciudad de prueba',
  timezone: 'America/Bogota',
  center: { lat: 6.25, lng: -75.57 },
  defaultZoom: 12,
  locales: ['es', 'en'],
  defaultLocale: 'es',
  theme: VERDE_PACIFICO,
});

async function cleanUp() {
  await removeCityWithContent(ctx.migrator, NEW_CITY);
  await ctx.migrator.db.delete(categories).where(inArray(categories.slug, CATEGORY_SLUGS));
}

beforeAll(async () => {
  ctx = await setupPanel({ city: CITY, other: OTHER, people: PEOPLE });
  await cleanUp();
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(ctx.deps);
});

afterAll(async () => {
  await cleanUp();
  await ctx.close();
});

describe('every endpoint answers 401 and 403 (docs/05-permisos.md)', () => {
  const endpoints: [string, string, unknown][] = [
    ['GET', '/tenants', undefined],
    ['POST', '/tenants', newCity('test-platform-x')],
    ['PATCH', '/tenants/00000000-0000-4000-8000-000000000000', { name: 'X' }],
    ['GET', '/categories', undefined],
    ['POST', '/categories', { kind: 'place', slug: 'x', names: { es: 'X', en: 'X' } }],
    ['PATCH', '/categories/00000000-0000-4000-8000-000000000000', { position: 1 }],
    ['GET', '/audit', undefined],
  ];

  it('answers 401 without a session and 403 to a city admin', async () => {
    for (const [method, path, body] of endpoints) {
      expect((await ctx.call(method, `/v1/admin${path}`, undefined, body)).status).toBe(401);
      const res = await ctx.call(method, `/v1/admin${path}`, ctx.cookies.admin, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });
});

describe('cities (criterion: the superadmin creates a second city, and it starts empty)', () => {
  it('creates a draft city that the panel opens empty, and logs it globally', async () => {
    const city = await dataOf<City>(
      await ctx.call('POST', '/v1/admin/tenants', ctx.cookies.superadmin, newCity(NEW_CITY)),
      201,
    );
    const at = (path: string) => `/v1/${NEW_CITY}/admin${path}`;
    const places = await dataOf<unknown[]>(
      await ctx.call('GET', at('/places'), ctx.cookies.superadmin),
    );
    const routes = await dataOf<unknown[]>(
      await ctx.call('GET', at('/routes'), ctx.cookies.superadmin),
    );
    const zones = await dataOf<unknown[]>(
      await ctx.call('GET', at('/zones'), ctx.cookies.superadmin),
    );
    const members = await dataOf<unknown[]>(
      await ctx.call('GET', at('/members'), ctx.cookies.superadmin),
    );
    const log = await ctx.migrator.db
      .select({ action: adminAuditLog.action, actorId: adminAuditLog.actorId })
      .from(adminAuditLog)
      .where(eq(adminAuditLog.entityId, city.id));

    expect(city).toMatchObject({ slug: NEW_CITY, status: 'draft' });
    expect([places, routes, zones, members]).toEqual([[], [], [], []]);
    expect(log).toEqual([{ action: 'tenant.create', actorId: ctx.ids.superadmin }]);
    // A draft city is not public yet, and Cali's admin has no role in it.
    expect((await ctx.call('GET', `/v1/${NEW_CITY}`)).status).toBe(404);
    expect((await ctx.call('GET', at('/places'), ctx.cookies.admin)).status).toBe(403);
  });

  it('refuses reserved, malformed and taken slugs', async () => {
    for (const slug of ['admin', 'plataforma', 'Mayúsculas', NEW_CITY]) {
      const res = await ctx.call(
        'POST',
        '/v1/admin/tenants',
        ctx.cookies.superadmin,
        newCity(slug),
      );
      expect(res.status, slug).toBe(slug === NEW_CITY ? 409 : 400);
    }
  });

  it('rejects an unknown IANA timezone with 400 before touching the database', async () => {
    const res = await ctx.call('POST', '/v1/admin/tenants', ctx.cookies.superadmin, {
      ...newCity('test-platform-bad-tz'),
      timezone: 'Mars/Olympus',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { details?: { path?: string }[] };
    expect(body.details?.some((detail) => detail.path === 'timezone')).toBe(true);
  });

  it('activates a city, which then answers in public, and lists every status', async () => {
    const [created] = (
      await dataOf<City[]>(
        await ctx.call('GET', '/v1/admin/tenants?limit=100', ctx.cookies.superadmin),
      )
    ).filter((city) => city.slug === NEW_CITY);
    if (!created) throw new Error('New city missing from the list');

    const active = await dataOf<City>(
      await ctx.call('PATCH', `/v1/admin/tenants/${created.id}`, ctx.cookies.superadmin, {
        status: 'active',
        name: 'Medellín de prueba',
      }),
    );
    const unknown = await ctx.call(
      'PATCH',
      '/v1/admin/tenants/00000000-0000-4000-8000-000000000000',
      ctx.cookies.superadmin,
      { name: 'Nadie' },
    );

    expect(created.status).toBe('draft');
    expect(active.status).toBe('active');
    expect((await ctx.call('GET', `/v1/${NEW_CITY}`)).status).toBe(200);
    expect(unknown.status).toBe(404);
  });

  it('lets a member of the new city in once given a role', async () => {
    const [city] = (
      await dataOf<City[]>(
        await ctx.call('GET', '/v1/admin/tenants?limit=100', ctx.cookies.superadmin),
      )
    ).filter((item) => item.slug === NEW_CITY);
    await addMembership(ctx.migrator, city?.id ?? '', ctx.ids.admin, 'admin');

    expect((await ctx.call('GET', `/v1/${NEW_CITY}/admin/places`, ctx.cookies.admin)).status).toBe(
      200,
    );
  });
});

describe('categories', () => {
  it('creates and edits a category with names in both languages; the kind never changes', async () => {
    const created = await dataOf<{ id: string; names: Record<string, string> }>(
      await ctx.call('POST', '/v1/admin/categories', ctx.cookies.superadmin, {
        kind: 'place',
        slug: CATEGORY_SLUGS[0],
        icon: 'bread',
        names: { es: 'Panadería', en: 'Bakery' },
      }),
      201,
    );
    const edited = await dataOf<{ names: Record<string, string> }>(
      await ctx.call('PATCH', `/v1/admin/categories/${created.id}`, ctx.cookies.superadmin, {
        names: { en: 'Bakery shop' },
      }),
    );
    const kind = await ctx.call(
      'PATCH',
      `/v1/admin/categories/${created.id}`,
      ctx.cookies.superadmin,
      {
        kind: 'event',
      },
    );
    const taken = await ctx.call('POST', '/v1/admin/categories', ctx.cookies.superadmin, {
      kind: 'place',
      slug: CATEGORY_SLUGS[0],
      names: { es: 'Otra', en: 'Other' },
    });

    expect(created.names).toEqual({ es: 'Panadería', en: 'Bakery' });
    expect(edited.names).toEqual({ es: 'Panadería', en: 'Bakery shop' });
    expect(kind.status).toBe(400);
    const unknown = await ctx.call(
      'PATCH',
      '/v1/admin/categories/00000000-0000-4000-8000-000000000000',
      ctx.cookies.superadmin,
      { position: 1 },
    );
    expect(unknown.status).toBe(404);
    expect(taken.status).toBe(409);
  });

  it('reads the global audit log, newest first', async () => {
    const log = await dataOf<{ action: string }[]>(
      await ctx.call('GET', '/v1/admin/audit?entityType=category', ctx.cookies.superadmin),
    );

    expect(log.map((entry) => entry.action).slice(0, 2)).toEqual([
      'category.update',
      'category.create',
    ]);
  });
});

describe('public cache after a platform change (D-063)', () => {
  it('shows a renamed category at once in the public catalog of a city', async () => {
    const path = `/v1/${CITY}/categories?kind=place&locale=es&limit=50`;
    const created = await dataOf<{ id: string }>(
      await ctx.call('POST', '/v1/admin/categories', ctx.cookies.superadmin, {
        kind: 'place',
        slug: CATEGORY_SLUGS[1],
        names: { es: 'Antes', en: 'Before' },
      }),
      201,
    );
    const names = async () => {
      const res = await ctx.call('GET', path);
      const body = (await res.json()) as { data: { id: string; name: string }[] };
      return {
        cache: res.headers.get('x-cache'),
        name: body.data.find((c) => c.id === created.id)?.name,
      };
    };

    await names();
    expect(await names()).toEqual({ cache: 'HIT', name: 'Antes' });
    await dataOf(
      await ctx.call('PATCH', `/v1/admin/categories/${created.id}`, ctx.cookies.superadmin, {
        names: { es: 'Después' },
      }),
    );

    expect(await names()).toEqual({ cache: 'MISS', name: 'Después' });
  });

  it('takes a paused city out of the public list at once', async () => {
    const slugs = async () => {
      const res = await ctx.call('GET', '/v1/tenants?limit=50');
      const body = (await res.json()) as { data: { slug: string }[] };
      return { cache: res.headers.get('x-cache'), slugs: body.data.map((city) => city.slug) };
    };
    await slugs();
    expect((await slugs()).cache).toBe('HIT');
    expect((await slugs()).slugs).toContain(OTHER);

    await dataOf(
      await ctx.call('PATCH', `/v1/admin/tenants/${ctx.otherId}`, ctx.cookies.superadmin, {
        status: 'paused',
      }),
    );
    const after = await slugs();
    await dataOf(
      await ctx.call('PATCH', `/v1/admin/tenants/${ctx.otherId}`, ctx.cookies.superadmin, {
        status: 'active',
      }),
    );

    expect(after.slugs).not.toContain(OTHER);
  });
});
