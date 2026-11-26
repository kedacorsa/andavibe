import { tenants, zones, zoneTranslations } from '@andavibe/db';
import { MAX_SHORT_LIST } from '@andavibe/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetRedis } from '../../../tests/helpers';
import { dataOf, type PanelContext, setupPanel } from '../../../tests/panel';

// D-058: the panel forms read their catalogs here, also in a city in draft.

const CITY = 'test-catalogs-city';
const OTHER = 'test-catalogs-other';
const PEOPLE = {
  admin: { email: 'catalogs-admin@andavibe.test', otherRole: 'admin' },
  editor: { email: 'catalogs-editor@andavibe.test', role: 'editor' },
  guide: { email: 'catalogs-guide@andavibe.test', role: 'guide' },
  otherEditor: { email: 'catalogs-other-editor@andavibe.test', otherRole: 'editor' },
} as const;
const SETUP_TIMEOUT_MS = 30_000;

interface Catalogs {
  categories: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  center: { lat: number; lng: number };
  zoom: number;
}

let ctx: PanelContext<keyof typeof PEOPLE>;
const path = `/v1/${CITY}/admin/catalogs`;

beforeAll(async () => {
  ctx = await setupPanel({ city: CITY, other: OTHER, people: PEOPLE });
  // A city still being prepared: the public API does not know it yet.
  await ctx.migrator.db.update(tenants).set({ status: 'draft' }).where(eq(tenants.id, ctx.cityId));
  await ctx.migrator.withTenant({ tenantId: ctx.cityId }, async (tx) => {
    const [zone] = await tx
      .insert(zones)
      .values({ tenantId: ctx.cityId, slug: 'centro', position: 1 })
      .returning({ id: zones.id });
    if (!zone) throw new Error('Zone missing');
    await tx
      .insert(zoneTranslations)
      .values({ tenantId: ctx.cityId, zoneId: zone.id, locale: 'es', name: 'Centro' });
  });
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(ctx.deps);
});

afterAll(async () => {
  await ctx.close();
});

describe('GET /v1/{city}/admin/catalogs (D-058)', () => {
  it('gives the forms their categories, zones and map in a city in draft', async () => {
    const catalogs = await dataOf<Catalogs>(await ctx.call('GET', path, ctx.cookies.editor));

    expect((await ctx.call('GET', `/v1/${CITY}`)).status).toBe(404);
    expect((await ctx.call('GET', `/v1/${CITY}/zones`)).status).toBe(404);
    expect(catalogs.zones).toEqual([{ id: expect.any(String) as string, name: 'Centro' }]);
    expect(catalogs.categories.length).toBeGreaterThan(0);
    expect(catalogs.categories.every((category) => category.name !== '')).toBe(true);
    expect(catalogs).toMatchObject({ center: { lat: 3.4, lng: -76.5 }, zoom: 12 });
  });

  it('answers 401 without a session and 403 without a role in the city', async () => {
    expect((await ctx.call('GET', path)).status).toBe(401);
    for (const who of ['guide', 'otherEditor'] as const) {
      expect((await ctx.call('GET', path, ctx.cookies[who])).status, who).toBe(403);
    }
  });

  it('never shows the zones of another city', async () => {
    const other = await dataOf<Catalogs>(
      await ctx.call('GET', `/v1/${OTHER}/admin/catalogs`, ctx.cookies.otherEditor),
    );

    expect(other.zones).toEqual([]);
  });
});

describe('short lists are capped (D-062)', () => {
  it('sends at most MAX_SHORT_LIST zones, in the zones list and in the catalogs', async () => {
    await ctx.migrator.withTenant({ tenantId: ctx.otherId }, (tx) =>
      tx.insert(zones).values(
        Array.from({ length: MAX_SHORT_LIST + 1 }, (_, index) => ({
          tenantId: ctx.otherId,
          slug: `zona-${String(index)}`,
          position: index,
        })),
      ),
    );

    const list = await dataOf<unknown[]>(
      await ctx.call('GET', `/v1/${OTHER}/admin/zones`, ctx.cookies.admin),
    );
    const catalogs = await dataOf<Catalogs>(
      await ctx.call('GET', `/v1/${OTHER}/admin/catalogs`, ctx.cookies.admin),
    );

    expect(list).toHaveLength(MAX_SHORT_LIST);
    expect(catalogs.zones).toHaveLength(MAX_SHORT_LIST);
  });
});
