import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { AppError } from '../../lib/errors';
import { sendData } from '../../lib/respond';

const READY_TIMEOUT_MS = 2000;

function withTimeout(promise: Promise<unknown>, ms: number): Promise<unknown> {
  return Promise.race([
    promise,
    new Promise((_resolve, reject) => {
      setTimeout(() => {
        reject(new Error(`timed out after ${String(ms)} ms`));
      }, ms).unref();
    }),
  ]);
}

export function createHealthController(deps: Pick<AppDeps, 'db' | 'redis' | 'logger'>) {
  const root: RequestHandler = (_req, res) => {
    sendData(res, { name: 'andavibe-api' });
  };

  /** The process is alive. Never touches the database or Redis. */
  const live: RequestHandler = (_req, res) => {
    sendData(res, { status: 'ok' });
  };

  /** Ready for traffic only when both the database and Redis answer. */
  const ready: RequestHandler = async (_req, res) => {
    try {
      await Promise.all([
        withTimeout(deps.db.ping(), READY_TIMEOUT_MS),
        withTimeout(deps.redis.ping(), READY_TIMEOUT_MS),
      ]);
    } catch (error) {
      deps.logger.warn({ err: error }, 'readiness check failed');
      throw new AppError('unavailable');
    }
    sendData(res, { status: 'ok' });
  };

  return { root, live, ready };
}
