import type { paginationSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { cacheKey } from '../../lib/cache';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { getCityConfig, listTenants } from './tenants.service';

export function createTenantsController(deps: AppDeps) {
  /** GET /v1/tenants: active cities. */
  const list: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof paginationSchema>(res, 'query');
    await sendCached(
      res,
      deps,
      cacheKey('platform', 'tenants', queryFingerprint(query)),
      CACHE_TTL.catalog,
      () => listTenants(deps, query),
    );
  };

  /** GET /v1/{city}: name, locales, map center and theme. */
  const config: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    await sendCached(res, deps, cacheKey(tenant.slug, 'config'), CACHE_TTL.catalog, () =>
      getCityConfig(deps, tenant),
    );
  };

  return { list, config };
}
