import type { listQuerySchema, localeQuerySchema, slugParamsSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, contentCacheKey, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { getRoute, listRoutes } from './routes.service';

export function createRoutesController(deps: AppDeps) {
  /** GET /v1/{city}/routes */
  const list: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const query = inputOf<typeof listQuerySchema>(res, 'query');
    const locale = query.locale ?? tenant.defaultLocale;
    const key = await contentCacheKey(deps, tenant.slug, locale, 'routes', queryFingerprint(query));
    await sendCached(res, deps, key, CACHE_TTL.list, () => listRoutes(deps, tenant, query));
  };

  /** GET /v1/{city}/routes/{slug} */
  const detail: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const { slug } = inputOf<typeof slugParamsSchema>(res, 'params');
    const { locale } = inputOf<typeof localeQuerySchema>(res, 'query');
    const key = await contentCacheKey(
      deps,
      tenant.slug,
      locale ?? tenant.defaultLocale,
      'route',
      slug,
    );
    await sendCached(res, deps, key, CACHE_TTL.detail, () => getRoute(deps, tenant, slug, locale));
  };

  return { list, detail };
}
