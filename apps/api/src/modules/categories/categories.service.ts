import { type categoriesQuerySchema, categoryOutputSchema } from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { listCategories } from './categories.repo';

const cursorSchema = z.object({ kind: z.string(), position: z.number().int(), id: z.uuid() });

export async function listCategoriesForCity(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  query: z.output<typeof categoriesQuerySchema>,
) {
  const { locale, fallback } = resolveLocale(query.locale, tenant);
  const rows = await listCategories(deps.db.db, {
    locale,
    fallback,
    kind: query.kind,
    after: decodeCursor(query.cursor, cursorSchema),
    limit: query.limit,
  });
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    kind: last.kind,
    position: last.position,
    id: last.id,
  }));
  return {
    data: items.map((row) => {
      const name = pickTranslation(row.name, row.defaultName);
      return categoryOutputSchema.parse({
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        icon: row.icon,
        name: name.value ?? row.slug,
        fallback: name.fallback,
      });
    }),
    page: { nextCursor, limit: query.limit },
  };
}
