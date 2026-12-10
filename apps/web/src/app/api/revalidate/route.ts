import { timingSafeEqual } from 'node:crypto';
import { revalidateInputSchema } from '@andavibe/shared';
import { revalidateTag } from 'next/cache';
import { clientIp, revalidateLimit } from '../../../lib/request-limit';

// The API calls this after it saves a public change (docs/03-api.md, D-071). The tags expire
// at once, so the next visit builds the page with the new data.

function authorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function answer(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

export async function POST(request: Request): Promise<Response> {
  // Counted before the secret, so guessing it costs a minute every 30 tries (D-077).
  const wait = revalidateLimit.consume(clientIp(request));
  if (wait !== null) {
    return answer(429, { error: { code: 'rate_limited' } }, { 'retry-after': String(wait) });
  }
  const secret = process.env.REVALIDATE_SECRET ?? '';
  // Without a secret nobody may expire the cache: the endpoint stays shut.
  if (secret.length < 32 || !authorized(request.headers.get('authorization'), secret)) {
    return answer(401, { error: { code: 'unauthorized' } });
  }
  const body: unknown = await request.json().catch(() => null);
  const input = revalidateInputSchema.safeParse(body);
  if (!input.success) return answer(400, { error: { code: 'validation_error' } });

  const tags = [...new Set(input.data.tags)];
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return answer(200, { data: { revalidated: tags } });
}
