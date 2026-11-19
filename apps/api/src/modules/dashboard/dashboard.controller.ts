import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { sendData } from '../../lib/respond';
import { getDashboard } from './dashboard.service';

export function createDashboardController(deps: AppDeps) {
  /** GET /v1/{city}/admin/dashboard */
  const show: RequestHandler = async (_req, res) => {
    sendData(res, await getDashboard(deps, tenantOf(res)));
  };

  return { show };
}
