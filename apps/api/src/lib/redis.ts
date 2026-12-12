import { Redis } from 'ioredis';

/** One client per process. Commands fail fast instead of piling up while Redis is down. */
export function createRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: 1 });
}

/** The queue's own client: its worker waits for Redis to come back, as BullMQ requires. */
export function createQueueRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: null });
}

export type { Redis };
