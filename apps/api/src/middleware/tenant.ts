import { slugSchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../app';
import { AppError } from '../lib/errors';
import { resolveTenant } from '../modules/tenants/tenants.service';

/**
 * Turns `{city}` into the tenant and stores it in res.locals.tenant. A malformed slug,
 * a missing city or, outside the panel, one that is not active all answer the same 404.
 */
export function tenant(
  deps: Pick<AppDeps, 'db' | 'redis'>,
  options: { scope: 'public' | 'panel' } = { scope: 'public' },
): RequestHandler {
  return async (req, res, next) => {
    const slug = slugSchema.safeParse(req.params.city);
    if (!slug.success) throw new AppError('not_found');
    const found = await resolveTenant(deps, slug.data, options.scope);
    if (!found) throw new AppError('not_found');
    res.locals.tenant = found;
    next();
  };
}
