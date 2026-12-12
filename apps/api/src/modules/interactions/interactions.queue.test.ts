import { type DbClient, interactionsDaily, places } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createReadCity,
  READ_CITY,
  type ReadCity,
  removeCityWithContent,
} from '../../../tests/content';
import { createMigrator } from '../../../tests/fixtures';
import { closeDeps, createTestDeps, resetRedis } from '../../../tests/helpers';
import type { AppDeps } from '../../app';
import { dayIn, interactionsKey } from '../../lib/interactions';
import { FLUSH_JOB, type InteractionsQueue, startInteractionsQueue } from './interactions.queue';

// Task 8 of sprint 5: the flush runs on its own, as a repeating BullMQ job (D-082).

const WAIT = { timeout: 10_000, interval: 50 };

let deps: AppDeps;
let migrator: DbClient;
let city: ReadCity;
let placeId: string;
const started: InteractionsQueue[] = [];

function start(overrides: Partial<AppDeps> = {}, options?: { everyMs: number }) {
  const running = startInteractionsQueue({ ...deps, ...overrides }, options);
  started.push(running);
  return running;
}

async function count(views: number) {
  const day = dayIn('America/Bogota', new Date());
  await deps.redis.hset(interactionsKey(city.tenantId, day), {
    [`place:${placeId}:view`]: String(views),
  });
}

async function stored() {
  const rows = await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx
      .select({ count: interactionsDaily.count })
      .from(interactionsDaily)
      .where(eq(interactionsDaily.targetId, placeId)),
  );
  return rows.map((row) => row.count);
}

beforeAll(async () => {
  deps = createTestDeps();
  migrator = createMigrator();
  city = await createReadCity(migrator);
  const [place] = await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx.select({ id: places.id }).from(places).where(eq(places.slug, 'bulk-00')),
  );
  placeId = place?.id ?? '';
});

beforeEach(async () => {
  await resetRedis(deps);
  await migrator.withTenant({ tenantId: city.tenantId }, (tx) =>
    tx.delete(interactionsDaily).where(eq(interactionsDaily.tenantId, city.tenantId)),
  );
});

afterEach(async () => {
  for (const running of started.splice(0)) await running.close();
});

afterAll(async () => {
  await resetRedis(deps);
  await removeCityWithContent(migrator, READ_CITY);
  await migrator.close();
  await closeDeps(deps);
});

describe('interactions queue', () => {
  it('repeats every 5 minutes, once for all the instances', async () => {
    const first = start();
    const second = start();
    await Promise.all([first.ready, second.ready]);

    const schedulers = await first.queue.getJobSchedulers();
    expect(schedulers.map(({ key, every }) => ({ key, every: Number(every) }))).toEqual([
      { key: FLUSH_JOB, every: 300_000 },
    ]);
  });

  it('writes the counters to the table again and again by itself', async () => {
    await count(2);
    await start({}, { everyMs: 200 }).ready;
    await expect.poll(stored, WAIT).toEqual([2]);

    await count(5);
    await expect.poll(stored, WAIT).toEqual([5]);
  });

  it('tries again when a flush fails, without waiting for the next turn', async () => {
    await count(3);
    let failures = 0;
    const db: DbClient = {
      ...deps.db,
      withTenant: (ctx, fn) => {
        if (failures > 0) return deps.db.withTenant(ctx, fn);
        failures += 1;
        return Promise.reject(new Error('database down'));
      },
    };
    await start({ db }).ready;

    await expect.poll(stored, WAIT).toEqual([3]);
    expect(failures).toBe(1);
  });
});
