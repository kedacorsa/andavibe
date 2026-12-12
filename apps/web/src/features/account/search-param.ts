import type { SearchParams } from '../../lib/place-filters';

/** The first value of a query parameter, or null. */
export function firstParam(params: SearchParams, name: string): string | null {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value) ?? null;
}
