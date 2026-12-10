import { revalidateInputSchema } from '@andavibe/shared';
import type { Logger } from './logger';

/**
 * Expires the page cache of the web after a public change is saved (docs/03-api.md, D-071).
 * It never throws: if the web does not answer, its pages follow their cache time.
 */
export interface WebCache {
  revalidate(tags: string[]): Promise<void>;
}

/** Long enough for a healthy web; a hung one does not hold the admin request. */
const TIMEOUT_MS = 3_000;

export function createHttpWebCache(options: {
  webUrl: string;
  secret: string;
  logger: Logger;
  fetch?: typeof fetch;
}): WebCache {
  const send = options.fetch ?? fetch;
  const endpoint = new URL('/api/revalidate', options.webUrl);
  return {
    async revalidate(tags) {
      const unique = [...new Set(tags)];
      if (unique.length === 0) return;
      const body = revalidateInputSchema.parse({ tags: unique });
      try {
        const res = await send(endpoint, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${options.secret}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) {
          options.logger.warn({ tags: unique, status: res.status }, 'web revalidation refused');
        }
      } catch (error) {
        options.logger.warn(
          { tags: unique, reason: error instanceof Error ? error.message : 'unknown' },
          'web revalidation failed; pages follow their cache time',
        );
      }
    },
  };
}

/** Keeps the tags it was asked to expire: tests, and local work without a web secret. */
export class MemoryWebCache implements WebCache {
  readonly calls: string[][] = [];

  revalidate(tags: string[]): Promise<void> {
    this.calls.push([...new Set(tags)]);
    return Promise.resolve();
  }

  /** Every tag expired so far, in order, without repeats. */
  get tags(): string[] {
    return [...new Set(this.calls.flat())];
  }
}
