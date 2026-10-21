import { categoriesQuerySchema } from '@andavibe/shared';
import { Router } from 'express';
import type { AppDeps } from '../../app';
import { validate } from '../../middleware/validate';
import { createCategoriesController } from './categories.controller';

/** Mounted under /v1/{city}/categories. */
export function categoriesRoutes(deps: AppDeps): Router {
  const controller = createCategoriesController(deps);
  const router = Router({ mergeParams: true });
  router.get('/', validate({ query: categoriesQuerySchema }), controller.list);
  return router;
}
