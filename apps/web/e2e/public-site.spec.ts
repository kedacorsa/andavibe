import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';

// Task 12 of sprint 4: open the home, filter places and see a place page in both languages.
// Every page also goes through axe: no accessibility violation, contrast included.

async function expectAccessible(page: Page) {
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

/**
 * Layout shift of the page so far: Google's threshold for good is 0.1. A first visit shows the
 * loading blocks while `next dev` compiles, so this also checks the switch to the page.
 */
async function expectStableLayout(page: Page) {
  const shift = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        new PerformanceObserver((list) => {
          resolve(
            list
              .getEntries()
              .reduce(
                (sum, entry) => sum + (entry as PerformanceEntry & { value: number }).value,
                0,
              ),
          );
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => {
          resolve(0);
        }, 1_000);
      }),
  );
  expect(shift).toBeLessThan(0.1);
}

/** The section links live in the header on desktop and in the bottom bar on phones. */
function section(page: Page, name: string) {
  return page
    .getByRole('navigation', { name: /Navegación principal|Main navigation/ })
    .filter({ visible: true })
    .getByRole('link', { name, exact: true });
}

test('home, filtered places and a place page, in Spanish and English', async ({ page }) => {
  await page.goto('/es/cali');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    "¿Qué hay pa' hacer en Cali?",
    FIRST_LOAD,
  );
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByRole('heading', { name: 'Los icónicos' })).toBeVisible();
  await expect(page.getByRole('link', { name: /La Ermita/ }).first()).toBeVisible();
  await expectStableLayout(page);
  await expectAccessible(page);

  // Filter: downtown and free.
  await section(page, 'Lugares').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lugares en Cali', FIRST_LOAD);
  await expectStableLayout(page);
  await page.getByLabel('Zona').selectOption('downtown');
  await page.getByLabel('Solo gratis').check();
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page).toHaveURL(/\/es\/cali\/lugares\?.*zone=downtown/, FIRST_LOAD);
  await expect(page).toHaveURL(/free=1/);
  const cards = page.getByRole('region', { name: 'Lugares' }).getByRole('listitem');
  await expect(cards.filter({ hasText: 'La Ermita' })).toHaveCount(1);
  for (const text of await cards.allInnerTexts()) expect(text).toContain('Gratis');
  await expectAccessible(page);

  // The place page, then the same page in English.
  await cards.filter({ hasText: 'La Ermita' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/es\/cali\/lugares\/la-ermita$/, FIRST_LOAD);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La Ermita', FIRST_LOAD);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    'href',
    /\/en\/cali\/places\/la-ermita$/,
  );
  await expect(page.getByRole('heading', { name: 'Por qué ir' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('navigation', { name: 'Idioma' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/en\/cali\/places\/la-ermita$/, FIRST_LOAD);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Why go' })).toBeVisible(FIRST_LOAD);
  await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveAttribute(
    'href',
    /\/es\/cali\/lugares\/la-ermita$/,
  );
  await expectAccessible(page);

  // English places list, filtered by category.
  await section(page, 'Places').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Places in Cali', FIRST_LOAD);
  await page.getByLabel('Category').selectOption('museum');
  await page.getByRole('button', { name: 'Filter' }).click();
  await expect(page).toHaveURL(/\/en\/cali\/places\?category=museum/, FIRST_LOAD);
  await expect(page.getByRole('region', { name: 'Places' }).getByRole('listitem')).toContainText([
    /Tertulia/,
  ]);
});

test('the map of a place downloads nothing until it is opened', async ({ page }) => {
  const tiles: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('tiles.openfreemap.org')) tiles.push(request.url());
  });

  await page.goto('/es/cali/lugares/la-ermita');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La Ermita', FIRST_LOAD);
  await page.waitForLoadState('networkidle');
  expect(tiles).toEqual([]);

  await page.getByRole('button', { name: 'Ver en el mapa' }).filter({ visible: true }).click();
  await expect(page.getByRole('region', { name: 'Mapa de La Ermita' })).toBeVisible(FIRST_LOAD);
  await expect.poll(() => tiles.length, FIRST_LOAD).toBeGreaterThan(0);
  await expect(page.getByText('OpenFreeMap').filter({ visible: true }).first()).toBeVisible();
});

test('an unknown place answers the not-found page in its language', async ({ page }) => {
  const res = await page.goto('/en/cali/places/does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    "We can't find this page",
    FIRST_LOAD,
  );
});

test('on desktop the keyboard reaches the place actions before routes and nearby places', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Phones show the actions right under the title');
  await page.goto('/es/cali/lugares/la-ermita');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La Ermita', FIRST_LOAD);

  const order: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    order.push(
      await page.evaluate(() => {
        const element = document.activeElement;
        return (
          (element?.getAttribute('aria-label') ?? (element as HTMLElement | null)?.innerText ?? '')
            .trim()
            .split('\n')[0] ?? ''
        );
      }),
    );
  }
  const at = (pattern: RegExp) => order.findIndex((label) => pattern.test(label));
  const actions = [/^Cómo llegar/, /^Guardar$/, /^Ya fui$/, /^Compartir$/].map(at);
  const related = [at(/^Cali en un día$/), at(/^San Antonio$/)];

  for (const index of [...actions, ...related]) expect(index).toBeGreaterThanOrEqual(0);
  expect(Math.max(...actions)).toBeLessThan(Math.min(...related));
});
