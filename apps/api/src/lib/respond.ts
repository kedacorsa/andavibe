import type { Response } from 'express';

export interface PageInfo {
  nextCursor: string | null;
  limit: number;
}

/** `{ "data": ... }` for a single resource (docs/03-api.md). */
export function sendData(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data });
}

/** `{ "data": [...], "page": { "nextCursor", "limit" } }` for a list. */
export function sendList(res: Response, data: unknown[], page: PageInfo): void {
  res.status(200).json({ data, page });
}
