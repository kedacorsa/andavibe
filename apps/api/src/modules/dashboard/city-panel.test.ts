import { VERDE_PACIFICO } from '@andavibe/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetRedis } from '../../../tests/helpers';
import { dataOf, type PanelContext, setupPanel } from '../../../tests/panel';
import { MemoryWebCache } from '../../lib/web-cache';

// Zones, audit log, settings and dashboard of the city panel (docs/03-api.md, "Ciudad").

const CITY = 'test-city-panel';
const OTHER = 'test-city-panel-other';
const PEOPLE = {
  admin: { email: 'city-panel-admin@andavibe.test', role: 'admin' },
  editor: { email: 'city-panel-editor@andavibe.test', role: 'editor' },
  otherAdmin: { email: 'city-panel-other-admin@andavibe.test', otherRole: 'admin' },
  outsider: { email: 'city-panel-outsider@andavibe.test' },
} as const;
const SETUP_TIMEOUT_MS = 30_000;

interface Zone {
  id: string;
  slug: string;
  names: { es: string | null; en: string | null };
}

let ctx: PanelContext<keyof typeof PEOPLE>;
const at = (path: string, city = CITY) => `/v1/${city}/admin${path}`;
// createTestDeps gives a MemoryWebCache: the tags the web would have expired (D-071).
function webTags(): string[] {
  const cache = ctx.deps.webCache;
  if (!(cache instanceof MemoryWebCache)) throw new Error('expected the memory web cache');
  return cache.tags;
}

beforeAll(async () => {
  ctx = await setupPanel({ city: CITY, other: OTHER, people: PEOPLE });
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(ctx.deps);
});

afterAll(async () => {
  await ctx.close();
});

describe('criterion: an editor does not reach team, zones or settings, and gets 403', () => {
  const adminOnly: [string, string, unknown][] = [
    ['GET', '/zones', undefined],
    ['POST', '/zones', { slug: 'x', names: { es: 'X', en: 'X' } }],
    // The role is checked before the zone is looked up: any id works here.
    ['PATCH', '/zones/00000000-0000-4000-8000-000000000000', { position: 1 }],
    ['GET', '/members', undefined],
    ['POST', '/members', { email: 'x@andavibe.test', role: 'editor' }],
    ['GET', '/settings', undefined],
    ['PATCH', '/settings', { defaultZoom: 13 }],
    ['GET', '/audit', undefined],
  ];

  it('answers 403 to the editor and 401 without a session', async () => {
    for (const [method, path, body] of adminOnly) {
      expect((await ctx.call(method, at(path), undefined, body)).status, path).toBe(401);
      const res = await ctx.call(method, at(path), ctx.cookies.editor, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });

  it('answers 403 to an admin of another city', async () => {
    for (const [method, path, body] of adminOnly) {
      const res = await ctx.call(method, at(path), ctx.cookies.otherAdmin, body);
      expect(res.status, `${method} ${path}`).toBe(403);
    }
  });

  it('shows the dashboard to the editor, not to a stranger', async () => {
    expect((await ctx.call('GET', at('/dashboard'), ctx.cookies.editor)).status).toBe(200);
    expect((await ctx.call('GET', at('/dashboard'), ctx.cookies.outsider)).status).toBe(403);
    expect((await ctx.call('GET', at('/dashboard'))).status).toBe(401);
  });
});

describe('zones', () => {
  it('creates and edits a zone with its name in both languages', async () => {
    const created = await dataOf<Zone>(
      await ctx.call('POST', at('/zones'), ctx.cookies.admin, {
        slug: 'oeste',
        position: 2,
        names: { es: 'Oeste', en: 'West' },
      }),
      201,
    );
    const edited = await dataOf<Zone>(
      await ctx.call('PATCH', at(`/zones/${created.id}`), ctx.cookies.admin, {
        names: { en: 'West side' },
      }),
    );
    const publicZones = await dataOf<{ slug: string; name: string }[]>(
      await ctx.call('GET', `/v1/${CITY}/zones?locale=en`),
    );

    expect(webTags()).toContain(`${CITY}:catalogs`);
    expect(created.names).toEqual({ es: 'Oeste', en: 'West' });
    expect(edited.names).toEqual({ es: 'Oeste', en: 'West side' });
    expect(publicZones).toContainEqual(
      expect.objectContaining({ slug: 'oeste', name: 'West side' }),
    );
  });

  it('refuses a zone without its English name, a taken slug, and one of another city', async () => {
    const zone = await dataOf<Zone>(
      await ctx.call('POST', at('/zones'), ctx.cookies.admin, {
        slug: 'sur',
        names: { es: 'Sur', en: 'South' },
      }),
      201,
    );

    const noEnglish = await ctx.call('POST', at('/zones'), ctx.cookies.admin, {
      slug: 'norte',
      names: { es: 'Norte' },
    });
    const taken = await ctx.call('POST', at('/zones'), ctx.cookies.admin, {
      slug: 'sur',
      names: { es: 'Sur', en: 'South' },
    });
    const foreign = await ctx.call(
      'PATCH',
      at(`/zones/${zone.id}`, OTHER),
      ctx.cookies.otherAdmin,
      {
        position: 9,
      },
    );

    expect(noEnglish.status).toBe(400);
    expect(taken.status).toBe(409);
    expect(foreign.status).toBe(404);
  });
});

describe('settings', () => {
  it('reads and changes the settings through update_tenant_settings (D-050)', async () => {
    const before = await dataOf<{ defaultZoom: number }>(
      await ctx.call('GET', at('/settings'), ctx.cookies.admin),
    );
    const after = await dataOf<{ defaultZoom: number; center: { lat: number; lng: number } }>(
      await ctx.call('PATCH', at('/settings'), ctx.cookies.admin, {
        defaultZoom: 14,
        center: { lat: 3.45, lng: -76.53 },
        theme: VERDE_PACIFICO,
      }),
    );
    const config = await dataOf<{ defaultZoom: number }>(await ctx.call('GET', `/v1/${CITY}`));

    expect(before.defaultZoom).toBe(12);
    expect(after).toMatchObject({ defaultZoom: 14, center: { lat: 3.45, lng: -76.53 } });
    expect(config.defaultZoom).toBe(14);
    expect(webTags()).toContain(`${CITY}:city`);
  });

  it('refuses a default locale outside the locales, and a theme of another shape', async () => {
    const locale = await ctx.call('PATCH', at('/settings'), ctx.cookies.admin, { locales: ['en'] });
    const theme = await ctx.call('PATCH', at('/settings'), ctx.cookies.admin, {
      theme: { primary: 'red' },
    });

    expect(locale.status).toBe(400);
    expect(theme.status).toBe(400);
  });
});

describe('audit log and dashboard', () => {
  it('lists the changes of the city, newest first, with their author', async () => {
    const log = await dataOf<{ action: string; actor: { email: string } | null }[]>(
      await ctx.call('GET', at('/audit?entityType=zone'), ctx.cookies.admin),
    );

    expect(log.length).toBeGreaterThan(0);
    expect(log.every((entry) => entry.action.startsWith('zone.'))).toBe(true);
    expect(log[0]?.actor?.email).toBe(PEOPLE.admin.email);
  });

  it('counts drafts and places without a real photo, never another city', async () => {
    await dataOf(
      await ctx.call('POST', at('/places'), ctx.cookies.editor, {
        translations: { es: { name: 'Borrador del tablero' } },
      }),
      201,
    );
    await dataOf(
      await ctx.call('POST', at('/routes'), ctx.cookies.editor, {
        translations: { es: { name: 'Ruta del tablero' } },
      }),
      201,
    );

    const dashboard = await dataOf<{
      drafts: { total: number; items: { type: string; name: string }[] };
      withoutRealPhoto: { total: number; items: { name: string }[] };
    }>(await ctx.call('GET', at('/dashboard'), ctx.cookies.editor));
    const other = await dataOf<{ drafts: { total: number } }>(
      await ctx.call('GET', at('/dashboard', OTHER), ctx.cookies.otherAdmin),
    );

    expect(dashboard.drafts.total).toBe(2);
    expect(dashboard.drafts.items.map((item) => item.type).sort()).toEqual(['place', 'route']);
    expect(dashboard.withoutRealPhoto.items.map((item) => item.name)).toEqual([
      'Borrador del tablero',
    ]);
    expect(other.drafts.total).toBe(0);
  });
});
