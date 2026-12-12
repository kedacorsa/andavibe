import type { InteractionInput } from '@andavibe/shared';
import { api } from '../../lib/browser-api';

/**
 * Counts an anonymous interaction (D-082). Nothing about the visitor goes with it, and a
 * failure is never shown: losing a count is better than bothering the visitor.
 */
export function track(city: string, input: InteractionInput): void {
  api.post(`/v1/${city}/interactions`, input).catch(() => undefined);
}
