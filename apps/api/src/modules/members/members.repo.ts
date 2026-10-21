import { memberships, type Tx } from '@andavibe/db';
import { and, eq } from 'drizzle-orm';

/**
 * The role of a user in one city, or null if not a member. The tenant filter is explicit:
 * the own_memberships policy also shows the user's rows from other cities (D-015).
 */
export async function findMembershipRole(
  tx: Tx,
  tenantId: string,
  userId: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, userId)));
  return row?.role ?? null;
}
