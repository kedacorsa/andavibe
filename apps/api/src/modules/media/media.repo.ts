import { media, placeMedia, routes, type Tx } from '@andavibe/db';
import type { AdminMediaQuery, UpdateMediaInput } from '@andavibe/shared';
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

export async function findMedia(tx: Tx, id: string): Promise<MediaRow | null> {
  const [row] = await tx.select().from(media).where(eq(media.id, id));
  return row ?? null;
}

export async function updateMedia(tx: Tx, id: string, values: UpdateMediaInput): Promise<MediaRow> {
  const [row] = await tx
    .update(media)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(media.id, id))
    .returning();
  if (!row) throw new Error('Media was not saved');
  return row;
}

/** Whether a place or a route uses the image. */
export async function mediaInUse(tx: Tx, id: string): Promise<boolean> {
  const [onPlace] = await tx
    .select({ id: placeMedia.id })
    .from(placeMedia)
    .where(eq(placeMedia.mediaId, id))
    .limit(1);
  if (onPlace) return true;
  const [onRoute] = await tx
    .select({ id: routes.id })
    .from(routes)
    .where(eq(routes.coverMediaId, id))
    .limit(1);
  return onRoute !== undefined;
}

export async function deleteMedia(tx: Tx, id: string): Promise<void> {
  await tx.delete(media).where(eq(media.id, id));
}
