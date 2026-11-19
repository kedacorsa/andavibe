import {
  type categoriesQuerySchema,
  categoryOutputSchema,
  type CreateCategoryInput,
  LOCALES,
  type PlatformCategoriesQuery,
  type PlatformCategory,
  platformCategoryOutputSchema,
  type UpdateCategoryInput,
} from '@andavibe/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app';
import { type AuditActor, recordPlatformAudit } from '../../lib/audit';
import type { TenantContext } from '../../lib/context';
import { decodeCursor, paginate } from '../../lib/cursor';
import { pickTranslation, resolveLocale } from '../../lib/locale';
import { AppError } from '../../lib/errors';
import { uniqueViolationOf } from '../../lib/pg-errors';
import {
  findPlatformCategory,
  insertCategory,
  listCategories,
  listPlatformCategories,
  updateCategoryRow,
  upsertCategoryName,
} from './categories.repo';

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

type PlatformRow = NonNullable<Awaited<ReturnType<typeof findPlatformCategory>>>;

function toPlatformCategory(row: PlatformRow): PlatformCategory {
  return platformCategoryOutputSchema.parse({
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    icon: row.icon,
    position: row.position,
    names: { es: row.nameEs, en: row.nameEn },
  });
}

const platformCursorSchema = z.object({
  kind: z.string(),
  position: z.number().int(),
  id: z.uuid(),
});

/** A slug taken within the kind answers 409. The public catalog follows within its TTL. */
function slugConflict(error: unknown): unknown {
  return uniqueViolationOf(error)?.constraint === 'categories_kind_slug_unique'
    ? new AppError('conflict', 'El slug ya existe')
    : error;
}

/** GET /v1/admin/categories */
export async function listCatalog(deps: Pick<AppDeps, 'db'>, query: PlatformCategoriesQuery) {
  const after = decodeCursor(query.cursor, platformCursorSchema);
  const rows = await listPlatformCategories(deps.db.db, {
    kind: query.kind,
    after,
    limit: query.limit,
  });
  const { items, nextCursor } = paginate(rows, query.limit, (last) => ({
    kind: last.kind,
    position: last.position,
    id: last.id,
  }));
  return { data: items.map(toPlatformCategory), page: { nextCursor, limit: query.limit } };
}

/** POST /v1/admin/categories, with its name in both languages, in the global audit log. */
export async function createCategory(
  deps: Pick<AppDeps, 'db'>,
  actor: AuditActor,
  input: CreateCategoryInput,
): Promise<PlatformCategory> {
  return deps.db.db
    .transaction(async (tx) => {
      const id = await insertCategory(tx, {
        kind: input.kind,
        slug: input.slug,
        icon: input.icon ?? null,
        position: input.position,
      });
      for (const locale of LOCALES) {
        await upsertCategoryName(tx, { categoryId: id, locale }, input.names[locale]);
      }
      await recordPlatformAudit(tx, actor, {
        action: 'category.create',
        entityType: 'category',
        entityId: id,
        changes: input,
      });
      const row = await findPlatformCategory(tx, id);
      if (!row) throw new Error('Category was not created');
      return toPlatformCategory(row);
    })
    .catch((error: unknown) => {
      throw slugConflict(error);
    });
}

/** PATCH /v1/admin/categories/{id}. The kind never changes. */
export async function updateCategory(
  deps: Pick<AppDeps, 'db'>,
  actor: AuditActor,
  id: string,
  input: UpdateCategoryInput,
): Promise<PlatformCategory> {
  return deps.db.db
    .transaction(async (tx) => {
      if (!(await findPlatformCategory(tx, id))) throw new AppError('not_found');
      const { names, ...columns } = input;
      await updateCategoryRow(tx, id, columns);
      for (const locale of LOCALES) {
        const name = names?.[locale];
        if (name) await upsertCategoryName(tx, { categoryId: id, locale }, name);
      }
      await recordPlatformAudit(tx, actor, {
        action: 'category.update',
        entityType: 'category',
        entityId: id,
        changes: input,
      });
      const row = await findPlatformCategory(tx, id);
      if (!row) throw new AppError('not_found');
      return toPlatformCategory(row);
    })
    .catch((error: unknown) => {
      throw slugConflict(error);
    });
}
