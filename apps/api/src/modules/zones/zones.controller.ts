import type { listQuerySchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { cacheKey } from '../../lib/cache';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { listZonesForCity } from './zones.service';

export function createZonesController(deps: AppDeps) {
  /** GET /v1/{city}/zones */
  const list: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const query = inputOf<typeof listQuerySchema>(res, 'query');
    const locale = query.locale ?? tenant.defaultLocale;
    const key = cacheKey(tenant.slug, locale, 'zones', queryFingerprint(query));
    await sendCached(res, deps, key, CACHE_TTL.catalog, () =>
      listZonesForCity(deps, tenant, query),
    );
  };

  return { list };
}
