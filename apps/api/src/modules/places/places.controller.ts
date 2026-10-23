import type { localeQuerySchema, placesQuerySchema, slugParamsSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, contentCacheKey, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { getPlace, listPlaces } from './places.service';

export function createPlacesController(deps: AppDeps) {
  /** GET /v1/{city}/places */
  const list: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const query = inputOf<typeof placesQuerySchema>(res, 'query');
    const locale = query.locale ?? tenant.defaultLocale;
    const key = await contentCacheKey(deps, tenant.slug, locale, 'places', queryFingerprint(query));
    await sendCached(res, deps, key, CACHE_TTL.list, () => listPlaces(deps, tenant, query));
  };

  /** GET /v1/{city}/places/{slug} */
  const detail: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const { slug } = inputOf<typeof slugParamsSchema>(res, 'params');
    const { locale } = inputOf<typeof localeQuerySchema>(res, 'query');
    const key = await contentCacheKey(
      deps,
      tenant.slug,
      locale ?? tenant.defaultLocale,
      'place',
      slug,
    );
    await sendCached(res, deps, key, CACHE_TTL.detail, () => getPlace(deps, tenant, slug, locale));
  };

  return { list, detail };
}
