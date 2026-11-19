import {
  categoriesQuerySchema,
  createCategoryInputSchema,
  idParamsSchema,
  platformCategoriesQuerySchema,
  updateCategoryInputSchema,
} from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createCategoriesController } from './categories.controller';

/** Mounted under /v1/{city}/categories. */
export function categoriesRoutes(deps: AppDeps): Router {
  const controller = createCategoriesController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', validate({ query: categoriesQuerySchema }), controller.list);
  return router;
}

/** The global catalog, under /v1/admin/categories. Superadmin only. */
export function platformCategoriesRoutes(deps: AppDeps): Router {
  const controller = createCategoriesController(deps);
  const canManage = authorize(deps, 'platform.categories');
  const router = Router();
  router.get(
    '/',
    canManage,
    validate({ query: platformCategoriesQuerySchema }),
    controller.platformList,
  );
  router.post(
    '/',
    canManage,
    validate({ body: createCategoryInputSchema }),
    controller.platformCreate,
  );
  router.patch(
    '/:id',
    canManage,
    validate({ params: idParamsSchema, body: updateCategoryInputSchema }),
    controller.platformUpdate,
  );
  return router;
}
