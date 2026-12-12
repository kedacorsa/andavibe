import { Queue, Worker } from 'bullmq';
import type { AppDeps } from '../../app';
import { createQueueRedis } from '../../lib/redis';
import { flushInteractions } from './interactions.service';

export const INTERACTIONS_QUEUE = 'interactions';
export const FLUSH_JOB = 'flush';
export const FLUSH_EVERY_MS = 5 * 60 * 1000;

export interface InteractionsQueue {
  queue: Queue;
  /** Resolves once the repeating job is in Redis. */
  ready: Promise<void>;
  /** Lets the running flush finish, then closes the queue's connections. */
  close: () => Promise<void>;
}

/**
 * The repeating flush of the interaction counters (D-082). Its worker runs in the API process,
 * one job at a time. Every instance registers the same scheduler id, so Redis keeps one. If
 * Redis is down the API still starts: the queue connects and registers when it comes back.
 */
export function startInteractionsQueue(
  deps: Pick<AppDeps, 'config' | 'db' | 'redis' | 'logger'>,
  { everyMs = FLUSH_EVERY_MS } = {},
): InteractionsQueue {
  const connection = createQueueRedis(deps.config.redisUrl);
  const queue = new Queue(INTERACTIONS_QUEUE, { connection });
  const worker = new Worker(
    INTERACTIONS_QUEUE,
    async () => {
      const rows = await flushInteractions(deps);
      deps.logger.info({ rows }, 'interactions flushed');
    },
    { connection, concurrency: 1 },
  );

  const onError = (error: unknown) => {
    deps.logger.error({ err: error }, 'interactions queue error');
  };
  connection.on('error', onError);
  queue.on('error', onError);
  worker.on('error', onError);
  worker.on('failed', (_job, error) => {
    deps.logger.error({ err: error }, 'interactions flush failed');
  });

  const ready = queue
    .upsertJobScheduler(
      FLUSH_JOB,
      { every: everyMs },
      {
        name: FLUSH_JOB,
        opts: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1_000 },
          removeOnComplete: 10,
          removeOnFail: 50,
        },
      },
    )
    .then(() => undefined, onError);

  return {
    queue,
    ready,
    close: async () => {
      await worker.close();
      await queue.close();
      connection.disconnect();
    },
  };
}
