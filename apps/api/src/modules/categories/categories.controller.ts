import type {
  categoriesQuerySchema,
  createCategoryInputSchema,
  idParamsSchema,
  platformCategoriesQuerySchema,
  updateCategoryInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { auditActorOf } from '../../lib/audit';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, contentCacheKey, queryFingerprint, sendCached } from '../../lib/public-cache';
import { sendData, sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import {
  createCategory,
  listCatalog,
  listCategoriesForCity,
  updateCategory,
} from './categories.service';

export function createCategoriesController(deps: AppDeps) {
  /** GET /v1/{city}/categories */
  const list: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    const query = inputOf<typeof categoriesQuerySchema>(res, 'query');
    const locale = query.locale ?? tenant.defaultLocale;
    // Under the content version of the city, like places and routes (D-043, D-063).
    const key = await contentCacheKey(
      deps,
      tenant.slug,
      locale,
      'categories',
      queryFingerprint(query),
    );
    await sendCached(res, deps, key, CACHE_TTL.catalog, () =>
      listCategoriesForCity(deps, tenant, query),
    );
  };

  /** GET /v1/admin/categories */
  const platformList: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof platformCategoriesQuerySchema>(res, 'query');
    const { data, page } = await listCatalog(deps, query);
    sendList(res, data, page);
  };

  /** POST /v1/admin/categories */
  const platformCreate: RequestHandler = async (req, res) => {
    const input = inputOf<typeof createCategoryInputSchema>(res, 'body');
    sendData(res, await createCategory(deps, auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/admin/categories/{id} */
  const platformUpdate: RequestHandler = async (req, res) => {
    const { id } = inputOf<typeof idParamsSchema>(res, 'params');
    const input = inputOf<typeof updateCategoryInputSchema>(res, 'body');
    sendData(res, await updateCategory(deps, auditActorOf(req, res), id, input));
  };

  return { list, platformList, platformCreate, platformUpdate };
}
