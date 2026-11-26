import { type Dashboard, dashboardOutputSchema } from '@andavibe/shared';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { type DashboardRow, draftRows, withoutRealPhotoRows } from './dashboard.repo';

/** Each group of the dashboard shows its 10 newest (D-055). */
export const DASHBOARD_ITEMS = 10;

function group(rows: DashboardRow[]) {
  return {
    total: rows[0]?.total ?? 0,
    items: rows.map((row) => ({
      id: row.id,
      type: row.type,
      kind: row.kind,
      name: row.name ?? '',
      status: row.status,
      coverKind: row.cover_kind,
      updatedAt: new Date(row.updated_at).toISOString(),
    })),
  };
}

/** GET /v1/{city}/admin/dashboard: what asks for action in the city. */
export async function getDashboard(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
): Promise<Dashboard> {
  return deps.db.withTenant({ tenantId: tenant.id }, async (tx) => {
    const drafts = await draftRows(tx, DASHBOARD_ITEMS);
    const withoutRealPhoto = await withoutRealPhotoRows(tx, DASHBOARD_ITEMS);
    return dashboardOutputSchema.parse({
      drafts: group(drafts),
      withoutRealPhoto: group(withoutRealPhoto),
    });
  });
}
