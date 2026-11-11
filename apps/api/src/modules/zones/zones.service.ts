import { type listQuerySchema, zoneOutputSchema } from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { listZones } from './zones.repo';

const cursorSchema = z.object({ position: z.number().int(), id: z.uuid() });

export async function listZonesForCity(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: z.output<typeof listQuerySchema>,
) {
  const { locale, fallback } = resolveLocale(query.locale, tenant);
  const after = decodeCursor(query.cursor, cursorSchema);
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listZones(tx, { locale, fallback, after, limit: query.limit }),
  );
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    position: last.position,
    id: last.id,
  }));
  return {
    data: items.map((row) => {
      const name = pickTranslation(row.name, row.defaultName);
      return zoneOutputSchema.parse({
        id: row.id,
        slug: row.slug,
        name: name.value ?? row.slug,
        fallback: name.fallback,
      });
    }),
    page: { nextCursor, limit: query.limit },
  };
}
