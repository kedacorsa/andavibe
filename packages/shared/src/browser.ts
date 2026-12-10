import { z } from 'zod';

/**
 * Zod probes `new Function` once to speed up parsing, and it does so while each object schema
 * is built. In a browser page, a Content-Security-Policy without 'unsafe-eval' reports that
 * probe as a violation (control 18 of docs/07-seguridad.md). So in a browser the speed-up is
 * off before any schema of this package exists; the API keeps it. Parsing stays the same.
 */
export function skipEvalProbe(inBrowser = 'window' in globalThis): void {
  if (inBrowser) z.config({ jitless: true });
}

skipEvalProbe();
