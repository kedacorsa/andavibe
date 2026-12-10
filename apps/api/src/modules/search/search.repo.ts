import {
  media,
  placeMedia,
  places,
  placeTranslations,
  routes,
  routeTranslations,
  type Tx,
} from '@andavibe/db';
import type { Locale } from '@andavibe/shared';
import { and, desc, eq, or, type SQL, sql } from 'drizzle-orm';
import { type AnyPgColumn, alias } from 'drizzle-orm/pg-core';
import { mediaColumns } from '../../lib/media';

// Every query here runs inside withTenant: RLS scopes it to the city. Matching uses the
// trigram indexes on the name columns (D-067).

/**
 * How alike a word of the name must be for `<%`. The default, 0.6, misses one wrong letter in
 * a short word (`ermta` is 0.5 to `La Ermita`); 0.45 finds it without bringing noise (D-067).
 */
export const WORD_SIMILARITY_THRESHOLD = 0.45;

/** Sets the threshold for the rest of the transaction only. */
export async function useSearchThreshold(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select set_config('pg_trgm.word_similarity_threshold', ${String(WORD_SIMILARITY_THRESHOLD)}, true)`,
  );
}

/** Escapes the ILIKE wildcards, so `%` or `_` typed by a visitor match themselves. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function nameMatches(name: AnyPgColumn, term: string): SQL {
  // A part of the name, or a word that looks like the term: `belalcazar` finds `Belalcázar`.
  return sql`(${name} ILIKE ${likePattern(term)} ESCAPE '\\' OR ${term} <% ${name})`;
}

function bestScore(term: string, names: AnyPgColumn[]): SQL<number> {
  const scores = names.map((name) => sql`coalesce(word_similarity(${term}, ${name}), 0)`);
  return sql<number>`greatest(${sql.join(scores, sql`, `)})::float8`;
}

interface SearchInput {
  term: string;
  locale: Locale;
  fallback: Locale;
  limit: number;
}

/** Published places of every kind whose name matches in the locale or the city's one. */
export async function searchPlaces(tx: Tx, input: SearchInput) {
  const tr = alias(placeTranslations, 'tr');
  const trd = alias(placeTranslations, 'trd');
  const score = bestScore(input.term, [tr.name, trd.name]);
  return tx
    .select({
      slug: places.slug,
      kind: places.kind,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      score,
      ...mediaColumns,
    })
    .from(places)
    .leftJoin(tr, and(eq(tr.placeId, places.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.placeId, places.id), eq(trd.locale, input.fallback)))
    .leftJoin(placeMedia, and(eq(placeMedia.placeId, places.id), eq(placeMedia.isCover, true)))
    .leftJoin(media, eq(media.id, placeMedia.mediaId))
    .where(
      and(
        eq(places.status, 'published'),
        or(nameMatches(tr.name, input.term), nameMatches(trd.name, input.term)),
      ),
    )
    .orderBy(desc(score), places.slug)
    .limit(input.limit);
}

/** Published routes whose name matches in the locale or the city's one. */
export async function searchRoutes(tx: Tx, input: SearchInput) {
  const tr = alias(routeTranslations, 'tr');
  const trd = alias(routeTranslations, 'trd');
  const score = bestScore(input.term, [tr.name, trd.name]);
  return tx
    .select({
      slug: routes.slug,
      name: tr.name,
      summary: tr.summary,
      defaultName: trd.name,
      defaultSummary: trd.summary,
      score,
      ...mediaColumns,
    })
    .from(routes)
    .leftJoin(tr, and(eq(tr.routeId, routes.id), eq(tr.locale, input.locale)))
    .leftJoin(trd, and(eq(trd.routeId, routes.id), eq(trd.locale, input.fallback)))
    .leftJoin(media, and(eq(media.tenantId, routes.tenantId), eq(media.id, routes.coverMediaId)))
    .where(
      and(
        eq(routes.status, 'published'),
        or(nameMatches(tr.name, input.term), nameMatches(trd.name, input.term)),
      ),
    )
    .orderBy(desc(score), routes.slug)
    .limit(input.limit);
}
