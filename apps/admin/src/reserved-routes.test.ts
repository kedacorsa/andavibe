import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RESERVED_CITY_SLUGS } from '@andavibe/shared';
import { describe, expect, it } from 'vitest';

// D-044: in the panel the city is the first path segment, so a fixed first-level route
// hides any city with the same slug. Every fixed route must be a reserved slug.
const appDir = fileURLToPath(new URL('./app', import.meta.url));

/**
 * First-level folders that Next.js serves under their own name. Dynamic segments
 * (`[city]`), route groups (`(group)`), private folders (`_name`) and parallel routes
 * (`@slot`) add no fixed segment.
 */
function fixedRoutes(): string[] {
  return readdirSync(appDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !/^[[(_@]/.test(entry.name))
    .map((entry) => entry.name);
}

describe('fixed routes of the panel', () => {
  it('are all reserved city slugs', () => {
    const reserved: readonly string[] = RESERVED_CITY_SLUGS;
    const missing = fixedRoutes().filter((route) => !reserved.includes(route));

    expect(
      missing,
      'add these to RESERVED_CITY_SLUGS in packages/shared and to docs/02-modelo-de-datos.md',
    ).toEqual([]);
  });

  it('finds the routes that exist today, so the check is not empty', () => {
    expect(fixedRoutes()).toContain('ingresar');
    expect(fixedRoutes()).not.toContain('[city]');
  });
});
