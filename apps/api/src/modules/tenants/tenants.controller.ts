import type {
  createTenantInputSchema,
  idParamsSchema,
  paginationSchema,
  updateSettingsInputSchema,
  updateTenantInputSchema,
} from '@andavibe/shared';
import type { RequestHandler } from 'express';
import type { AppDeps } from '../../app';
import { cacheKey } from '../../lib/cache';
import { citiesVersion } from '../../lib/content-version';
import { tenantOf } from '../../lib/context';
import { CACHE_TTL, queryFingerprint, sendCached } from '../../lib/public-cache';
import { inputOf } from '../../middleware/validate';
import { auditActorOf } from '../../lib/audit';
import { sendData, sendList } from '../../lib/respond';
import {
  createPlatformTenant,
  getCityConfig,
  getSettings,
  listPlatformTenants,
  listTenants,
  updatePlatformTenant,
  updateSettings,
} from './tenants.service';

export function createTenantsController(deps: AppDeps) {
  /** GET /v1/tenants: active cities. */
  const list: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof paginationSchema>(res, 'query');
    // Under the cities version, so a city that changes leaves the list at once (D-063).
    const version = await citiesVersion(deps);
    const key = version ? cacheKey('platform', 'tenants', version, queryFingerprint(query)) : null;
    await sendCached(res, deps, key, CACHE_TTL.catalog, () => listTenants(deps, query));
  };

  /** GET /v1/{city}: name, locales, map center and theme. */
  const config: RequestHandler = async (_req, res) => {
    const tenant = tenantOf(res);
    await sendCached(res, deps, cacheKey(tenant.slug, 'config'), CACHE_TTL.catalog, () =>
      getCityConfig(deps, tenant),
    );
  };

  /** GET /v1/{city}/admin/settings */
  const settings: RequestHandler = async (_req, res) => {
    sendData(res, await getSettings(deps, tenantOf(res)));
  };

  /** PATCH /v1/{city}/admin/settings */
  const changeSettings: RequestHandler = async (req, res) => {
    const input = inputOf<typeof updateSettingsInputSchema>(res, 'body');
    sendData(res, await updateSettings(deps, tenantOf(res), auditActorOf(req, res), input));
  };

  /** GET /v1/admin/tenants */
  const platformList: RequestHandler = async (_req, res) => {
    const query = inputOf<typeof paginationSchema>(res, 'query');
    const { data, page } = await listPlatformTenants(deps, query);
    sendList(res, data, page);
  };

  /** POST /v1/admin/tenants */
  const platformCreate: RequestHandler = async (req, res) => {
    const input = inputOf<typeof createTenantInputSchema>(res, 'body');
    sendData(res, await createPlatformTenant(deps, auditActorOf(req, res), input), 201);
  };

  /** PATCH /v1/admin/tenants/{id} */
  const platformUpdate: RequestHandler = async (req, res) => {
    const { id } = inputOf<typeof idParamsSchema>(res, 'params');
    const input = inputOf<typeof updateTenantInputSchema>(res, 'body');
    sendData(res, await updatePlatformTenant(deps, auditActorOf(req, res), id, input));
  };

  return { list, config, settings, changeSettings, platformList, platformCreate, platformUpdate };
}
