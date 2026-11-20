import { ApiError } from '../../lib/api';
import { errorText } from '../../lib/errors';
import { messages } from '../../lib/messages';

/** The panel text for a refused invitation: a used or expired link has its own. */
export function inviteErrorText(error: unknown): string {
  const invalid =
    error instanceof ApiError &&
    error.details.some((detail) => detail.path === 'body.token' && detail.code === 'invalid_token');
  return invalid ? messages.invite.invalid : errorText(error);
}
