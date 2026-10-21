import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeDeps,
  createTestDeps,
  resetRedis,
  type RunningServer,
  startServer,
} from '../../../tests/helpers';
import { type AppDeps, createApp } from '../../app';

interface Item {
  slug: string;
  name: string;
  kind?: string;
}
interface ListBody {
  data: Item[];
  page: { nextCursor: string | null; limit: number };
}

let deps: AppDeps;
let server: RunningServer;

beforeAll(async () => {
  deps = createTestDeps();
  server = await startServer(createApp(deps));
});

beforeEach(async () => {
  await resetRedis(deps);
});

afterAll(async () => {
  await server.close();
  await closeDeps(deps);
});

async function get(path: string): Promise<{ status: number; body: ListBody }> {
  const res = await fetch(server.url(path));
  return { status: res.status, body: (await res.json()) as ListBody };
}

describe('GET /v1/{city}/categories', () => {
  it('lists place categories in catalog order, in English', async () => {
    const { status, body } = await get('/v1/cali/categories?kind=place&locale=en&limit=3');

    expect(status).toBe(200);
    expect(body.data).toEqual([
      { slug: 'viewpoint', kind: 'place', icon: null, name: 'Viewpoints', fallback: false },
      { slug: 'nature', kind: 'place', icon: null, name: 'Parks & nature', fallback: false },
      { slug: 'museum', kind: 'place', icon: null, name: 'Museums', fallback: false },
    ]);
    expect(body.page.nextCursor).not.toBeNull();
  });

  it('pages through the whole catalog without repeating', async () => {
    const slugs: string[] = [];
    let cursor: string | null = null;
    do {
      const path: string = `/v1/cali/categories?limit=5${cursor ? `&cursor=${cursor}` : ''}`;
      const { body } = await get(path);
      slugs.push(...body.data.map((item) => `${item.kind ?? ''}:${item.slug}`));
      cursor = body.page.nextCursor;
    } while (cursor);

    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toContain('event:music');
    expect(slugs).toContain('place:river');
  });
});

describe('GET /v1/{city}/zones', () => {
  it('lists the zones of the city in order, in the default locale', async () => {
    const { status, body } = await get('/v1/cali/zones');

    expect(status).toBe(200);
    expect(body.data.map((zone) => zone.name)).toEqual([
      'Norte',
      'Centro',
      'Oeste',
      'Sur',
      'Oriente',
      'Zona rural',
    ]);
  });
});
