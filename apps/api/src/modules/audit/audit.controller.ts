import type { auditQuerySchema } from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { tenantOf } from '../../lib/context';
import { sendList } from '../../lib/respond';
import { inputOf } from '../../middleware/validate';
import { listCityAuditLog, listPlatformAuditLog } from './audit.service';

/** Reads of the audit logs. Nothing writes here: every write logs itself (lib/audit.ts). */
export function createAuditController(deps: AppDeps) {
  /** GET /v1/{city}/admin/audit */
  const city: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof auditQuerySchema>(res, 'query');
    const { data, page } = await listCityAuditLog(deps, tenantOf(res), query);
    sendList(res, data, page);
  };

  /** GET /v1/admin/audit */
  const platform: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof auditQuerySchema>(res, 'query');
    const { data, page } = await listPlatformAuditLog(deps, query);
    sendList(res, data, page);
  };

  return { city, platform };
}
