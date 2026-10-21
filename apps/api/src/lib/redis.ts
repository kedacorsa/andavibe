import { Redis } from 'ioredis';

/** One client per process. Commands fail fast instead of piling up while Redis is down. */
export function createRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: 1 });
}

export type { Redis };
