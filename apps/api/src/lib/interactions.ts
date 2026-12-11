import {
  INTERACTION_KINDS,
  type InteractionKind,
  TARGET_TYPES,
  type TargetType,
} from '@andavibe/shared';
import { z } from 'zod';
import type { Redis } from './redis';

/** Two days: the flush covers today and yesterday, then the key can go (D-082). */
export const INTERACTION_KEY_SECONDS = 2 * 24 * 60 * 60;

/** The day of `at` in the city's calendar, as YYYY-MM-DD. */
export function dayIn(timezone: string, at: Date): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** The day before a YYYY-MM-DD day. */
export function dayBefore(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (date ?? 1) - 1))
    .toISOString()
    .slice(0, 10);
}

/** One hash per city and day; no user and no IP, in the key or in the fields. */
export function interactionsKey(tenantId: string, day: string): string {
  return `interactions:${tenantId}:${day}`;
}

export interface InteractionTarget {
  targetType: TargetType;
  targetId: string;
  kind: InteractionKind;
}

/** Adds one to today's total of the target and kind, in the city's calendar. */
export async function countInteraction(
  redis: Redis,
  tenant: { id: string; timezone: string },
  target: InteractionTarget,
  at = new Date(),
): Promise<void> {
  const key = interactionsKey(tenant.id, dayIn(tenant.timezone, at));
  await redis
    .multi()
    .hincrby(key, `${target.targetType}:${target.targetId}:${target.kind}`, 1)
    .expire(key, INTERACTION_KEY_SECONDS)
    .exec();
}

const fieldSchema = z.object({
  targetType: z.enum(TARGET_TYPES),
  targetId: z.uuid(),
  kind: z.enum(INTERACTION_KINDS),
});

export interface DayCount extends InteractionTarget {
  count: number;
}

/** The totals of a city's day; a field that does not parse is left out. */
export async function readDay(redis: Redis, tenantId: string, day: string): Promise<DayCount[]> {
  const hash = await redis.hgetall(interactionsKey(tenantId, day));
  const counts: DayCount[] = [];
  for (const [field, value] of Object.entries(hash)) {
    const [targetType, targetId, kind] = field.split(':');
    const parsed = fieldSchema.safeParse({ targetType, targetId, kind });
    const count = Number(value);
    if (parsed.success && Number.isSafeInteger(count) && count > 0) {
      counts.push({ ...parsed.data, count });
    }
  }
  return counts;
}
