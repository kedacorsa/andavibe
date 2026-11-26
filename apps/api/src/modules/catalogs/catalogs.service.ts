import { type PanelCatalogs, panelCatalogsOutputSchema } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { AppError } from '../../lib/errors';
import { cityMap, cityZones, placeCategories } from './catalogs.repo';

/**
 * GET /v1/{city}/admin/catalogs: what the panel forms need, also in a city in draft, where
 * the public endpoints answer 404 (D-058).
 */
export async function getPanelCatalogs(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
): Promise<PanelCatalogs> {
  return deps.db.withTenant({ tenantId: tenant.id }, async (tx) => {
    const categoryRows = await placeCategories(tx);
    const zoneRows = await cityZones(tx);
    const map = await cityMap(tx, tenant.id);
    if (!map) throw new AppError('not_found');
    return panelCatalogsOutputSchema.parse({
      categories: categoryRows.map((row) => ({ id: row.id, name: row.name ?? row.slug })),
      zones: zoneRows.map((row) => ({ id: row.id, name: row.name ?? row.slug })),
      center: { lat: map.center.lat, lng: map.center.lng },
      zoom: map.defaultZoom,
    });
  });
}
