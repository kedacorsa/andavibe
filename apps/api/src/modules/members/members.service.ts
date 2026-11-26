import { randomBytes } from 'node:crypto';
import type { Tx } from '@andavibe/db';
import {
  type InviteMemberInput,
  type Locale,
  type Member,
  memberOutputSchema,
  type UpdateMemberInput,
} from '@andavibe/shared';
import type { AppDeps } from '../../app';
import { type AuditActor, recordAudit } from '../../lib/audit';
import type { TenantContext } from '../../lib/context';
import { AppError } from '../../lib/errors';
import { sendInBackground } from '../../lib/mailer';
import { htmlFromText } from '../../lib/mail-html';
import { MESSAGES, message } from '../../lib/messages';
import { hashToken } from '../../lib/sessions';
import {
  closeSessions,
  countAdmins,
  deleteMembership,
  findMember,
  findMembershipRole,
  findUserForInvite,
  insertInvitedUser,
  insertMembership,
  listMembers,
  replaceInviteToken,
  updateMembershipRole,
} from './members.repo';

/** An invitation link works once, for 72 hours (D-054). */
export const INVITE_TOKEN_HOURS = 72;

type MemberRow = NonNullable<Awaited<ReturnType<typeof findMember>>>;

function toMember(row: MemberRow): Member {
  return memberOutputSchema.parse({ ...row, createdAt: row.createdAt.toISOString() });
}

async function requireMember(tx: Tx, tenant: TenantContext, id: string): Promise<MemberRow> {
  const row = await findMember(tx, tenant.id, id);
  if (!row) throw new AppError('not_found');
  return row;
}

/** GET /v1/{city}/admin/members */
export async function listTeam(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
): Promise<Member[]> {
  const rows = await deps.db.withTenant({ tenantId: tenant.id }, (tx) =>
    listMembers(tx, tenant.id),
  );
  return rows.map(toMember);
}

/**
 * POST /v1/{city}/admin/members. An account with a password gets the role and a notice; an
 * account without one, new or not, gets the role and an invitation link (D-054). Sessions
 * of that account close, so its new duration applies (D-029).
 */
export async function inviteMember(
  deps: Pick<AppDeps, 'db' | 'mailer' | 'config' | 'logger'>,
  tenant: TenantContext,
  actor: AuditActor,
  input: InviteMemberInput,
): Promise<Member> {
  const { member, mail } = await deps.db.withTenant(
    { tenantId: tenant.id, userId: actor.userId },
    async (tx) => {
      const existing = await findUserForInvite(tx, input.email);
      const userId = existing?.id ?? (await insertInvitedUser(tx, input.email));
      // Asked directly, not through the capped team list (D-062).
      if ((await findMembershipRole(tx, tenant.id, userId)) !== null)
        throw new AppError('conflict', 'Ya tiene rol en esta ciudad');
      const id = await insertMembership(tx, { tenantId: tenant.id, userId, role: input.role });
      await closeSessions(tx, userId);

      let token: string | null = null;
      if (!existing?.hasPassword) {
        token = randomBytes(32).toString('base64url');
        await replaceInviteToken(tx, {
          userId,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + INVITE_TOKEN_HOURS * 60 * 60 * 1000),
        });
      }
      await recordAudit(tx, tenant.id, actor, {
        action: 'member.invite',
        entityType: 'member',
        entityId: id,
        changes: { email: input.email, role: input.role },
      });
      const row = await requireMember(tx, tenant, id);
      return {
        member: toMember(row),
        mail: { token, name: existing?.name ?? '', locale: (existing?.locale ?? 'es') as Locale },
      };
    },
  );

  const values = { city: tenant.slug, role: input.role, name: mail.name };
  const key = mail.token ? 'teamInvite' : 'teamAdded';
  const link = mail.token
    ? `${deps.config.adminUrl}/ingresar/invitacion?token=${mail.token}`
    : `${deps.config.adminUrl}/ingresar`;
  const { subject, text } = message(mail.locale, key, {
    ...values,
    hours: String(INVITE_TOKEN_HOURS),
    link,
  });
  // Text and HTML say the same; the HTML turns the link into a button (D-059).
  const html = htmlFromText({ text, link, button: MESSAGES[mail.locale][key].button });
  sendInBackground(deps.mailer, deps.logger, { to: input.email, subject, text, html });
  return member;
}

/** Nobody leaves the city without an admin: demoting or removing the last one is 409. */
async function assertKeepsAnAdmin(tx: Tx, tenant: TenantContext, row: MemberRow): Promise<void> {
  if (row.role === 'admin' && (await countAdmins(tx, tenant.id)) <= 1) {
    throw new AppError('conflict', 'La ciudad se quedaría sin admin');
  }
}

/** PATCH /v1/{city}/admin/members/{id}. Nobody changes their own role (rule 1 of 05-permisos.md). */
export async function changeMemberRole(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
  input: UpdateMemberInput,
): Promise<Member> {
  return deps.db.withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
    const row = await requireMember(tx, tenant, id);
    if (row.userId === actor.userId) throw new AppError('forbidden');
    if (row.role === input.role) return toMember(row);
    if (input.role !== 'admin') await assertKeepsAnAdmin(tx, tenant, row);
    await updateMembershipRole(tx, id, input.role);
    await closeSessions(tx, row.userId);
    await recordAudit(tx, tenant.id, actor, {
      action: 'member.update',
      entityType: 'member',
      entityId: id,
      changes: { from: row.role, to: input.role },
    });
    return toMember(await requireMember(tx, tenant, id));
  });
}

/** DELETE /v1/{city}/admin/members/{id}. One can leave, if another admin stays (D-054). */
export async function removeMember(
  deps: Pick<AppDeps, 'db'>,
  tenant: TenantContext,
  actor: AuditActor,
  id: string,
): Promise<void> {
  await deps.db.withTenant({ tenantId: tenant.id, userId: actor.userId }, async (tx) => {
    const row = await requireMember(tx, tenant, id);
    await assertKeepsAnAdmin(tx, tenant, row);
    await deleteMembership(tx, id);
    await closeSessions(tx, row.userId);
    await recordAudit(tx, tenant.id, actor, {
      action: 'member.remove',
      entityType: 'member',
      entityId: id,
      changes: { userId: row.userId, role: row.role },
    });
  });
}
