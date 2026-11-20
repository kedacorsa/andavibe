import { ApiError } from '../../lib/api';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';

/** Invitation links carry 32 random bytes in base64url: 43 characters (D-054). */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** A link copied with a piece missing or extra is caught here, before asking the API. */
export function tokenLooksValid(token: string): boolean {
  return TOKEN_FORMAT.test(token);
}

export type InviteProblem = 'invalid' | 'expired' | 'used';

/** What went wrong with the link, if the API said it was the link (D-059). */
export function inviteProblemOf(error: unknown): InviteProblem | null {
  if (!(error instanceof ApiError)) return null;
  const detail = error.details.find((item) => item.path === 'body.token');
  if (!detail) return null;
  if (detail.code === 'token_expired') return 'expired';
  if (detail.code === 'token_used') return 'used';
  // invalid_token, or a format the API refused.
  return 'invalid';
}

/** The panel text for a refused invitation: each problem of the link has its own. */
export function inviteErrorText(error: unknown): string {
  const problem = inviteProblemOf(error);
  return problem ? messages.invite.problems[problem] : errorText(error);
}
