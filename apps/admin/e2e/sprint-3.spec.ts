import { expect, type Page, test } from '@playwright/test';
import { signIn } from './sign-in';

// Sprint 3 walkthroughs: the route editor with its stops, the refusal of Publish, and a
// second city created by the superadmin that starts empty. They share one sign-in, since
// each two-factor code works once (D-037).

const CITY_SLUG = 'prueba-e2e';

test.describe.configure({ mode: 'serial' });

let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await signIn(page);
});

test.afterAll(async () => {
  await page.close();
});

const stopNames = (route: Page) =>
  route.locator('#field-stops > ol > li').getByRole('heading', { level: 3 });

test('create a route, add stops, see why it cannot publish, reorder and keep the order', async () => {
  const stamp = String(Date.now());
  await page.goto('/cali/rutas');
  await page.getByRole('link', { name: 'Nueva ruta' }).click();
  await expect(page.getByText('Guarda el borrador para poder agregar paradas.')).toBeVisible();
  await page.getByLabel('Nombre (Español)').fill(`Ruta de prueba ${stamp}`);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page).toHaveURL(/\/cali\/rutas\/[0-9a-f-]{36}\?guardado=1$/);

  // Three stops that only exist in this route, created from the editor.
  for (const name of ['Uno', 'Dos', 'Tres']) {
    await page.getByLabel('Nombre de la parada (Español)').fill(`${name} ${stamp}`);
    await page.getByRole('button', { name: 'Crear y agregar' }).click();
    await expect(stopNames(page).last()).toContainText(`${name} ${stamp}`);
  }

  // Publishing with things missing says so above the box and takes the focus to the list.
  await page.getByRole('button', { name: 'Publicar' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'No se puede publicar todavía' }),
  ).toHaveText(/^No se puede publicar todavía: faltan \d+ datos\.$/);
  await expect(page.locator('#pending')).toBeFocused();
  await expect(page.locator('#pending')).toBeInViewport();
  await expect(page.locator('#pending')).toContainText(`La parada Uno ${stamp} no está publicada.`);

  // Reorder with the keyboard-friendly buttons, save, and the order survives a reload.
  await page
    .locator('#field-stops > ol > li')
    .first()
    .getByRole('button', { name: 'Bajar' })
    .click();
  await expect(stopNames(page).first()).toContainText(`Dos ${stamp}`);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page.getByRole('status')).toHaveText('Guardado.');
  await page.reload();
  await expect(stopNames(page)).toHaveText([
    `Parada 1: Dos ${stamp}`,
    `Parada 2: Uno ${stamp}`,
    `Parada 3: Tres ${stamp}`,
  ]);

  // Clean up: archive the route, which asks first.
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByText('Estado:').locator('..')).toContainText('Archivado');
});

test('the superadmin creates a second city from the panel and it starts empty', async () => {
  await page.goto('/plataforma/ciudades');
  await expect(page.getByRole('heading', { name: 'Ciudades de la plataforma' })).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: CITY_SLUG });

  // CI starts from a fresh database; a local one may already have it from an earlier run.
  if ((await row.count()) === 0) {
    await page.getByLabel('Identificador (slug)').fill(CITY_SLUG);
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba E2E');
    await page.getByLabel('Latitud del centro').fill('6.25');
    await page.getByLabel('Longitud del centro').fill('-75.57');
    await page.getByRole('button', { name: 'Crear ciudad' }).click();
    await expect(page.getByRole('status')).toHaveText('La ciudad quedó creada en borrador.');
  }
  await expect(row.getByRole('combobox')).toHaveValue('draft');

  // Opened in the panel, it has nothing of Cali.
  await row.getByRole('link', { name: 'Abrir en el panel' }).click();
  await expect(page).toHaveURL(new RegExp(`/${CITY_SLUG}$`));
  await expect(page.getByText('No hay borradores pendientes.')).toBeVisible();
  await page.goto(`/${CITY_SLUG}/lugares`);
  await expect(page.getByText('Todavía no hay lugares en esta ciudad.')).toBeVisible();
  await page.goto(`/${CITY_SLUG}/rutas`);
  await expect(page.getByText('Todavía no hay rutas en esta ciudad.')).toBeVisible();

  // The forms load in a city still in draft (D-058).
  await page.goto(`/${CITY_SLUG}/lugares/nuevo`);
  await expect(page.getByLabel('Categoría')).toBeVisible();
});
