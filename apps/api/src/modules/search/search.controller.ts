import type { searchQuerySchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { sendData } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { search } from './search.service';

export function createSearchController(deps: AppDeps) {
  /** GET /v1/{city}/search. Not cached in Redis: almost every query is different (D-067). */
  const find: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof searchQuerySchema>(res, 'query');
    sendData(res, await search(deps, tenantOf(res), query));
  };

  return { find };
}
