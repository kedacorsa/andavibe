import type { categoriesQuerySchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { cacheKey } from '../../lib/cache';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { listCategoriesForCity } from './categories.service';

export function createCategoriesController(deps: AppDeps) {
  /** GET /v1/{city}/categories */
  const list: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const query = inputOf<typeof categoriesQuerySchema>(res, 'query');
    const locale = query.locale ?? tenant.defaultLocale;
    const key = cacheKey(tenant.slug, locale, 'categories', queryFingerprint(query));
    await sendCached(res, deps, key, CACHE_TTL.catalog, () =>
      listCategoriesForCity(deps, tenant, query),
    );
  };

  return { list };
}
