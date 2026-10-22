import { categories, categoryTranslations, type Database } from '@andavibe/db';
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
