import { media, type Tx } from '@andavibe/db';
import type { AdminMediaQuery } from '@andavibe/shared';
import { and, desc, eq, sql } from 'drizzle-orm';

// Every query here runs inside withTenant: RLS scopes it to the city.

export type MediaRow = typeof media.$inferSelect;
export type MediaInsert = typeof media.$inferInsert;

export interface MediaCursor {
  createdMs: number;
  id: string;
}

const createdMs = sql<number>`floor(extract(epoch from ${media.createdAt}) * 1000)::float8`;

export async function insertMedia(tx: Tx, values: MediaInsert): Promise<MediaRow> {
  const [row] = await tx.insert(media).values(values).returning();
  if (!row) throw new Error('Media was not saved');
  return row;
}

/** The library of the city, newest first. */
export function listMedia(tx: Tx, input: { query: AdminMediaQuery; after?: MediaCursor }) {
  const { query, after } = input;
  return tx
    .select({ row: media, createdMs })
    .from(media)
    .where(
      and(
        query.kind ? eq(media.kind, query.kind) : undefined,
        after
          ? sql`(${createdMs}, ${media.id}) < (${after.createdMs}, ${after.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(createdMs), desc(media.id))
    .limit(query.limit + 1);
}
