import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** No accessibility violation on the page, contrast included. */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    // The map canvas and its tiles are third-party drawing, not text of the site.
    .exclude('.maplibregl-map')
    .analyze();
  expect(
    violations.map(
      (violation) =>
        `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).join(', ')})`,
    ),
  ).toEqual([]);
}

/** The section links live in the header on desktop and in the bottom bar on phones. */
export function section(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: /Navegación principal|Main navigation/ })
    .filter({ visible: true })
    .getByRole('link', { name, exact: true });
}
