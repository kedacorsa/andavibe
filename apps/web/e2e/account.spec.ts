import { expect, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';
import { expectAccessible } from './helpers';

// Task 11 of sprint 5: create an account, save a place and see it in Guardados. The account
// deletes itself at the end; `pnpm db:clean-e2e` removes it if a run stops halfway (D-060).

const PLACE = '/es/cali/lugares/cristo-rey';

test('create an account from Guardar, save a place and find it in Guardados', async ({
  page,
}, testInfo) => {
  const name = 'E2E Cuenta';
  const email = `e2e-${String(Date.now())}-${testInfo.project.name}@andavibe.test`;
  const visibleButton = (label: string) =>
    page.getByRole('button', { name: label, exact: true }).filter({ visible: true });

  // Without an account, Guardar leads to sign-in and comes back to the place.
  await page.goto(PLACE);
  await page
    .getByRole('link', { name: 'Guardar', exact: true })
    .filter({ visible: true })
    .click(FIRST_LOAD);
  await expect(page).toHaveURL(
    /\/es\/ingresar\?next=%2Fes%2Fcali%2Flugares%2Fcristo-rey$/,
    FIRST_LOAD,
  );
  await page.getByRole('link', { name: 'Crea una' }).click();
  await expect(page.getByRole('heading', { name: 'Crea tu cuenta' })).toBeVisible(FIRST_LOAD);
  await expectAccessible(page);

  await page.getByLabel('Nombre').fill(name);
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill('una-clave-de-prueba-larga');
  // The captcha (Cloudflare's test key) answers on its own after a moment.
  const done = page.getByText(`Listo, ${name}. Tu cuenta quedó creada.`);
  await expect(async () => {
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await expect(done).toBeVisible({ timeout: 3_000 });
  }).toPass(FIRST_LOAD);
  await page.getByRole('link', { name: 'Seguir explorando' }).click();
  await expect(page).toHaveURL(new RegExp(`${PLACE}$`), FIRST_LOAD);

  await visibleButton('Guardar').click(FIRST_LOAD);
  await expect(visibleButton('Guardado')).toHaveAttribute('aria-pressed', 'true');

  // The page itself is the same for everyone, so it stays cacheable with a session (D-080).
  const html = await (await page.request.get(PLACE)).text();
  expect(html).not.toContain(name);
  expect(html).not.toContain('aria-pressed="true"');

  await page.getByRole('link', { name: 'Guardados' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mis guardados' })).toBeVisible(
    FIRST_LOAD,
  );
  const favorites = page.getByRole('tabpanel');
  await expect(favorites.getByRole('link', { name: /Cristo Rey/ })).toBeVisible(FIRST_LOAD);
  await expectAccessible(page);

  // Clean up through the screen, which also checks deleting an account.
  await page.getByRole('link', { name: 'Mi cuenta' }).click();
  await page.getByRole('button', { name: 'Eliminar mi cuenta' }).click(FIRST_LOAD);
  await page.getByRole('button', { name: 'Sí, eliminar mi cuenta' }).click();
  await expect(page).toHaveURL(/\/es\/cali$/, FIRST_LOAD);
  await expect(page.getByRole('link', { name: 'Ingresar' }).first()).toBeVisible(FIRST_LOAD);
});
