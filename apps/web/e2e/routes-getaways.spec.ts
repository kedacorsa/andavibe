import { expect, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';
import { expectAccessible, section } from './helpers';

// Tasks 1 and 2 of sprint 5: routes and getaways, without an account, in both languages.

test('a route with its map and numbered stops, in Spanish and English', async ({ page }) => {
  const tiles: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('tiles.openfreemap.org')) tiles.push(request.url());
  });

  await page.goto('/es/cali');
  await section(page, 'Rutas').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rutas por Cali', FIRST_LOAD);
  await expectAccessible(page);

  await page.getByRole('link', { name: /Cali en un día/ }).click();
  await expect(page).toHaveURL(/\/es\/cali\/rutas\/cali-en-un-dia$/, FIRST_LOAD);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cali en un día', FIRST_LOAD);
  // After client navigations Next can leave the first page's alternates in the head on phones;
  // crawlers load each page on its own, so only this page's link is checked (D-088).
  await expect(
    page.locator('link[rel="alternate"][hreflang="en"][href$="/en/cali/routes/cali-en-un-dia"]'),
  ).toHaveCount(1, FIRST_LOAD);
  const stops = page.getByRole('region', { name: 'Paradas' }).getByRole('listitem');
  await expect(stops).toHaveCount(3);
  await expect(stops.first()).toContainText('La Ermita');
  await expectAccessible(page);

  // The map, like the place one, downloads nothing until it is opened.
  await page.waitForLoadState('networkidle');
  expect(tiles).toEqual([]);
  await page.getByRole('button', { name: 'Ver el recorrido en el mapa' }).click();
  await expect(page.getByRole('region', { name: 'Mapa de la ruta Cali en un día' })).toBeVisible(
    FIRST_LOAD,
  );
  await expect.poll(() => tiles.length, FIRST_LOAD).toBeGreaterThan(0);

  // Each stop links to its page.
  await stops.first().getByRole('link').click();
  await expect(page).toHaveURL(/\/es\/cali\/lugares\/la-ermita$/, FIRST_LOAD);

  await page.goto('/en/cali/routes/cali-en-un-dia');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Stops' })).toBeVisible(FIRST_LOAD);
});

test('getaways: list and page, and the old address under places moves', async ({ page }) => {
  await page.goto('/en/cali/getaways');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Getaways from Cali',
    FIRST_LOAD,
  );
  const card = page.getByRole('link', { name: /La Cumbre/ });
  await expect(card).toContainText('from Cali');
  await expectAccessible(page);

  await card.click();
  await expect(page).toHaveURL(/\/en\/cali\/getaways\/la-cumbre$/, FIRST_LOAD);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La Cumbre', FIRST_LOAD);
  await expect(page.getByText('Travel time').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveAttribute(
    'href',
    /\/es\/cali\/escapadas\/la-cumbre$/,
  );
  await expectAccessible(page);

  await page.goto('/es/cali/lugares/la-cumbre');
  await expect(page).toHaveURL(/\/es\/cali\/escapadas\/la-cumbre$/, FIRST_LOAD);
});
