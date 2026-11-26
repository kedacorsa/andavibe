import type { Tx } from '@andavibe/db';
import { sql } from 'drizzle-orm';

// Runs inside withTenant: RLS scopes every table to the city.

export type DashboardRow = {
  id: string;
  type: 'place' | 'route';
  kind: string | null;
  name: string | null;
  status: string;
  cover_kind: string | null;
  updated_at: Date;
  total: number;
};

/** Places of every kind and routes still in draft, newest change first, with their total. */
export async function draftRows(tx: Tx, limit: number): Promise<DashboardRow[]> {
  const result = await tx.execute<DashboardRow>(sql`
    WITH drafts AS (
      SELECT p.id, 'place' AS type, p.kind, p.status, p.updated_at,
             (SELECT name FROM place_translations t WHERE t.place_id = p.id AND t.locale = 'es')
               AS name
      FROM places p WHERE p.status = 'draft'
      UNION ALL
      SELECT r.id, 'route' AS type, NULL AS kind, r.status, r.updated_at,
             (SELECT name FROM route_translations t WHERE t.route_id = r.id AND t.locale = 'es')
               AS name
      FROM routes r WHERE r.status = 'draft'
    )
    SELECT id, type, kind, name, status, NULL AS cover_kind, updated_at,
           count(*) OVER ()::int AS total
    FROM drafts ORDER BY updated_at DESC, id DESC LIMIT ${limit}`);
  return result.rows;
}

/**
 * Places and getaways, not archived, whose cover is not a real photo: none, or an
 * illustration. Stops may go without photos (D-052).
 */
export async function withoutRealPhotoRows(tx: Tx, limit: number): Promise<DashboardRow[]> {
  const result = await tx.execute<DashboardRow>(sql`
    SELECT p.id, 'place' AS type, p.kind, p.status, p.updated_at,
           (SELECT name FROM place_translations t WHERE t.place_id = p.id AND t.locale = 'es')
             AS name,
           m.kind AS cover_kind,
           count(*) OVER ()::int AS total
    FROM places p
    LEFT JOIN place_media pm ON pm.place_id = p.id AND pm.is_cover
    LEFT JOIN media m ON m.id = pm.media_id
    WHERE p.kind IN ('place', 'getaway') AND p.status <> 'archived'
      AND (m.kind IS NULL OR m.kind <> 'photo')
    ORDER BY p.updated_at DESC, p.id DESC LIMIT ${limit}`);
  return result.rows;
}
