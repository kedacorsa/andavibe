import { createHash, randomBytes } from 'node:crypto';
import { type Database, sessions, users } from '@andavibe/db';
import { eq } from 'drizzle-orm';
import type { SessionContext } from './context';

// Session lengths from D-029.
export const PUBLIC_SESSION_SECONDS = 30 * 24 * 60 * 60;
export const STAFF_SESSION_SECONDS = 12 * 60 * 60;
export const STAFF_IDLE_SECONDS = 2 * 60 * 60;
/** A session waiting for its two-factor code lives this long (D-037). */
export const PENDING_MFA_SECONDS = 10 * 60;
// Writes are throttled: last_seen_at moves at most once a minute, a public renewal once a day.
const TOUCH_EVERY_MS = 60 * 1000;
const RENEW_WHEN_LEFT_MS = (PUBLIC_SESSION_SECONDS - 24 * 60 * 60) * 1000;
const MAX_USER_AGENT = 512;

/** Only the hash is stored; the token itself lives in the cookie (control 9). */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface NewSession {
  token: string;
  maxAgeSeconds: number;
}

/**
 * Opens a session. `mfa` is 'pending' for staff who still owe their two-factor code, and
 * 'verified' once they gave it; only a verified session reaches the panel (D-037).
 */
export async function createSession(
  db: Database,
  input: {
    userId: string;
    staff: boolean;
    mfa?: 'pending' | 'verified';
    ip?: string;
    userAgent?: string;
  },
  now = new Date(),
): Promise<NewSession> {
  const token = randomBytes(32).toString('base64url');
  const maxAgeSeconds =
    input.mfa === 'pending'
      ? PENDING_MFA_SECONDS
      : input.staff
        ? STAFF_SESSION_SECONDS
        : PUBLIC_SESSION_SECONDS;
  await db.insert(sessions).values({
    userId: input.userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(now.getTime() + maxAgeSeconds * 1000),
    lastSeenAt: now,
    idleTimeoutSeconds: input.staff ? STAFF_IDLE_SECONDS : null,
    mfaVerifiedAt: input.mfa === 'verified' ? now : null,
    ip: input.ip ?? null,
    userAgent: input.userAgent?.slice(0, MAX_USER_AGENT) ?? null,
  });
  return { token, maxAgeSeconds };
}

export interface FoundSession {
  session: SessionContext;
  /** Set when a public session was extended, so the cookie can be renewed too. */
  renewedMaxAgeSeconds: number | null;
}

/**
 * Looks up a session by its token. Expired, idle or disabled sessions are deleted and
 * treated as missing. Valid ones are touched and, for public users, renewed.
 */
export async function findSession(
  db: Database,
  token: string,
  now = new Date(),
): Promise<FoundSession | null> {
  const [row] = await db
    .select({
      id: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      idleTimeoutSeconds: sessions.idleTimeoutSeconds,
      mfaVerifiedAt: sessions.mfaVerifiedAt,
      userId: users.id,
      userStatus: users.status,
      isSuperadmin: users.isSuperadmin,
      locale: users.locale,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, hashToken(token)));
  if (!row) return null;

  const lastSeen = row.lastSeenAt ?? now;
  const idleExpired =
    row.idleTimeoutSeconds !== null &&
    now.getTime() - lastSeen.getTime() >= row.idleTimeoutSeconds * 1000;
  if (row.expiresAt <= now || idleExpired || row.userStatus !== 'active') {
    await deleteSession(db, row.id);
    return null;
  }

  const update: { lastSeenAt?: Date; expiresAt?: Date } = {};
  if (now.getTime() - lastSeen.getTime() >= TOUCH_EVERY_MS) update.lastSeenAt = now;
  let renewedMaxAgeSeconds: number | null = null;
  if (
    row.idleTimeoutSeconds === null &&
    row.expiresAt.getTime() - now.getTime() < RENEW_WHEN_LEFT_MS
  ) {
    update.expiresAt = new Date(now.getTime() + PUBLIC_SESSION_SECONDS * 1000);
    update.lastSeenAt = now;
    renewedMaxAgeSeconds = PUBLIC_SESSION_SECONDS;
  }
  if (update.lastSeenAt || update.expiresAt) {
    await db.update(sessions).set(update).where(eq(sessions.id, row.id));
  }

  return {
    session: {
      id: row.id,
      mfaVerified: row.mfaVerifiedAt !== null,
      user: { id: row.userId, isSuperadmin: row.isSuperadmin, locale: row.locale },
    },
    renewedMaxAgeSeconds,
  };
}

export async function deleteSession(db: Database, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Closes every session of a user, for example after a password change (D-029). */
export async function deleteUserSessions(db: Database, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}
