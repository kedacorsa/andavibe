import { authTokens, users } from '@andavibe/db';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDeps, GENEROUS_LIMITS, resetRedis } from '../../../tests/helpers';
import { dataOf, type PanelContext, setupPanel } from '../../../tests/panel';
import { MemoryMailer } from '../../lib/mailer';

// D-059: accepting an invitation is limited per link and per wrong links of an IP, and
// tells apart a link that is not valid, one already used and one that expired.

const CITY = 'test-invite-city';
const OTHER = 'test-invite-other';
const PEOPLE = { admin: { email: 'invite-admin@andavibe.test', role: 'admin' } } as const;
const INVITED = ['invite-a@andavibe.test', 'invite-b@andavibe.test', 'invite-c@andavibe.test'];
const SETUP_TIMEOUT_MS = 30_000;
const WRONG = 'A'.repeat(43);
const ACCEPT = '/v1/auth/invite/accept';

const mailer = new MemoryMailer();
let ctx: PanelContext<keyof typeof PEOPLE>;

beforeAll(async () => {
  const deps = createTestDeps({
    mailer,
    rateLimits: {
      ...GENEROUS_LIMITS,
      inviteByToken: { points: 2, durationSeconds: 3600 },
      inviteFailuresByIp: { points: 3, durationSeconds: 3600 },
    },
  });
  ctx = await setupPanel({ city: CITY, other: OTHER, people: PEOPLE, deps });
}, SETUP_TIMEOUT_MS);

beforeEach(async () => {
  await resetRedis(ctx.deps);
  mailer.messages.length = 0;
  await ctx.migrator.db.delete(users).where(inArray(users.email, INVITED));
});

afterAll(async () => {
  await ctx.migrator.db.delete(users).where(inArray(users.email, INVITED));
  await ctx.close();
});

/** Invites an email and returns the token of the link that the email carries. */
async function invite(email: string): Promise<string> {
  await dataOf(
    await ctx.call('POST', `/v1/${CITY}/admin/members`, ctx.cookies.admin, {
      email,
      role: 'editor',
    }),
    201,
  );
  const text = mailer.messages.find((message) => message.to === email)?.text ?? '';
  const token = /token=([\w-]{43})/.exec(text)?.[1];
  if (!token) throw new Error('No token in the email');
  return token;
}

const accept = (token: string, password = 'una-clave-larga') =>
  ctx.call('POST', ACCEPT, undefined, { token, name: 'Nueva', password });

async function codeOf(res: Response): Promise<string | undefined> {
  const body = (await res.json()) as { error: { details: { code: string }[] } };
  return body.error.details[0]?.code;
}

describe('POST /v1/auth/invite/accept (D-059)', () => {
  it('answers a malformed link with 400 before any limit', async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const res = await accept('enlace-mal-copiado');
      expect(res.status).toBe(400);
    }
    expect((await accept(await invite(INVITED[0] ?? ''))).status).toBe(204);
  });

  it('tells apart a link that is not valid, one already used and one that expired', async () => {
    const used = await invite(INVITED[0] ?? '');
    await accept(used);
    const expired = await invite(INVITED[1] ?? '');
    await ctx.migrator.db
      .update(authTokens)
      .set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(authTokens.kind, 'invite'));

    expect(await codeOf(await accept(WRONG))).toBe('invalid_token');
    expect(await codeOf(await accept(used))).toBe('token_used');
    expect(await codeOf(await accept(expired))).toBe('token_expired');
  });

  it('never lets a few wrong links block the right one', async () => {
    const right = await invite(INVITED[0] ?? '');
    for (const wrong of ['B', 'C'].map((letter) => letter.repeat(43))) {
      expect((await accept(wrong)).status).toBe(400);
    }

    expect((await accept(right)).status).toBe(204);
  });

  it('counts tries per link, so one link spent does not block another', async () => {
    const first = await invite(INVITED[0] ?? '');
    const second = await invite(INVITED[1] ?? '');
    await accept(first);
    await accept(first);

    const third = await accept(first);
    expect(third.status).toBe(429);
    expect(third.headers.get('retry-after')).not.toBeNull();
    expect((await accept(second)).status).toBe(204);
  });

  it('makes an IP wait after too many links that are not valid', async () => {
    const right = await invite(INVITED[2] ?? '');
    for (const letter of ['D', 'E', 'F']) await accept(letter.repeat(43));

    expect((await accept('G'.repeat(43))).status).toBe(429);
    expect((await accept(right)).status).toBe(429);
  });
});
