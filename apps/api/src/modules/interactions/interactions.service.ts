import type { InteractionInput } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { countInteraction, dayBefore, dayIn, readDay } from '../../lib/interactions';
import { listTenantZones, writeDay } from './interactions.repo';

/** POST /v1/{city}/interactions: one more in today's Redis total, nothing else (D-082). */
export async function recordInteraction(
  deps: Pick<AppDeps, 'redis'>,
  tenant: TenantContext,
  input: InteractionInput,
): Promise<void> {
  await countInteraction(deps.redis, tenant, input);
}

/**
 * The queue job: copies today's and yesterday's totals of every city to interactions_daily.
 * Safe to repeat and to run late. Returns how many rows it wrote.
 */
export async function flushInteractions(
  deps: Pick<AppDeps, 'db' | 'redis'>,
  now = new Date(),
): Promise<number> {
  let written = 0;
  for (const city of await listTenantZones(deps.db.db)) {
    const today = dayIn(city.timezone, now);
    for (const day of [dayBefore(today), today]) {
      const counts = await readDay(deps.redis, city.id, day);
      if (!counts.length) continue;
      written += await deps.db.withTenant({ tenantId: city.id }, (tx) =>
        writeDay(tx, city.id, day, counts),
      );
    }
  }
  return written;
}
