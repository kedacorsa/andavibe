/**
 * A per-key limit in the memory of this server, for the few endpoints the web answers itself
 * (D-077). The web has no Redis: each instance counts its own requests, which is enough to
 * stop guessing a secret, not to share a budget between instances.
 */
export interface WindowLimiter {
  /** Spends one request of the key; null when allowed, else the seconds to wait. */
  consume(key: string, now?: number): number | null;
  reset(): void;
}

/** Keys kept before the expired ones are swept, so a flood of new IPs cannot grow it forever. */
const SWEEP_AT = 1_000;

export function createWindowLimiter(points: number, windowMs: number): WindowLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    consume(key, now = Date.now()) {
      if (windows.size >= SWEEP_AT) {
        for (const [stored, window] of windows) {
          if (now - window.start >= windowMs) windows.delete(stored);
        }
      }
      const window = windows.get(key);
      if (!window || now - window.start >= windowMs) {
        windows.set(key, { start: now, count: 1 });
        return null;
      }
      window.count += 1;
      if (window.count <= points) return null;
      return Math.max(1, Math.ceil((window.start + windowMs - now) / 1_000));
    },
    reset() {
      windows.clear();
    },
  };
}

/** The address that sent the request: the first hop the hosting proxy recorded. */
export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** POST /api/revalidate: 30 calls a minute per IP, counted before the secret is checked. */
export const revalidateLimit = createWindowLimiter(30, 60_000);
