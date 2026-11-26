import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { sendData } from '../../lib/respond';
import { getPanelCatalogs } from './catalogs.service';

export function createCatalogsController(deps: AppDeps) {
  /** GET /v1/{city}/admin/catalogs */
  const show: RequestHandler = async (_req, res) => {
    sendData(res, await getPanelCatalogs(deps, tenantOf(res)));
  };

  return { show };
}
