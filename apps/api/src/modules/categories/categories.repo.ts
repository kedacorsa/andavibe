import { categories, categoryTranslations, type Database, type Tx } from '@andavibe/db';
import type { CategoryKind, Locale } from '@andavibe/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

export interface CategoryCursor {
  kind: string;
  position: number;
  id: string;
}

/** The global catalog, with names in the requested and the default locale. */
export function listCategories(
  db: Database,
  input: {
    locale: Locale;
    fallback: Locale;
    kind?: CategoryKind;
    after?: CategoryCursor;
    limit: number;
  },
) {
  const tr = alias(categoryTranslations, 'tr');
  const trd = alias(categoryTranslations, 'trd');
  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      kind: categories.kind,
      icon: categories.icon,
      position: categories.position,
      name: tr.name,
      defaultName: trd.name,
    })
    .from(categories)
    .leftJoin(tr, and(eq(tr.categoryId, categories.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.categoryId, categories.id), eq(trd.locale, input.fallback)))
    .where(
      and(
        input.kind ? eq(categories.kind, input.kind) : undefined,
        input.after
          ? sql`(${categories.kind}, ${categories.position}, ${categories.id}) > (${input.after.kind}, ${input.after.position}, ${input.after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(asc(categories.kind), asc(categories.position), asc(categories.id))
    .limit(input.limit + 1);
}

// Platform catalog (superadmin). Categories are global: no city is set.
// Correlated subqueries name the outer table in plain text: in a select without joins,
// Drizzle writes ${table.id} as a bare "id", which would point to the inner table.

const nameIn = (locale: Locale) => sql<string | null>`(SELECT name FROM category_translations t
  WHERE t.category_id = categories.id AND t.locale = ${locale})`;

const platformColumns = {
  id: categories.id,
  kind: categories.kind,
  slug: categories.slug,
  icon: categories.icon,
  position: categories.position,
  nameEs: nameIn('es'),
  nameEn: nameIn('en'),
};

/** The whole catalog, by kind and position. */
export function listPlatformCategories(
  db: Database,
  input: { kind?: CategoryKind; after?: CategoryCursor; limit: number },
) {
  return db
    .select(platformColumns)
    .from(categories)
    .where(
      and(
        input.kind ? eq(categories.kind, input.kind) : undefined,
        input.after
          ? sql`(${categories.kind}, ${categories.position}, ${categories.id}) > (${input.after.kind}, ${input.after.position}, ${input.after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(asc(categories.kind), asc(categories.position), asc(categories.id))
    .limit(input.limit + 1);
}

export async function findPlatformCategory(db: Database | Tx, id: string) {
  const [row] = await db.select(platformColumns).from(categories).where(eq(categories.id, id));
  return row ?? null;
}

export async function insertCategory(
  tx: Tx,
  values: { kind: CategoryKind; slug: string; icon: string | null; position: number },
): Promise<string> {
  const [row] = await tx.insert(categories).values(values).returning({ id: categories.id });
  if (!row) throw new Error('Category was not saved');
  return row.id;
}

export async function updateCategoryRow(
  tx: Tx,
  id: string,
  values: { slug?: string; icon?: string | null; position?: number },
): Promise<void> {
  await tx
    .update(categories)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(categories.id, id));
}

export async function upsertCategoryName(
  tx: Tx,
  key: { categoryId: string; locale: Locale },
  name: string,
): Promise<void> {
  await tx
    .insert(categoryTranslations)
    .values({ ...key, name })
    .onConflictDoUpdate({
      target: [categoryTranslations.categoryId, categoryTranslations.locale],
      set: { name, updatedAt: sql`now()` },
    });
}
