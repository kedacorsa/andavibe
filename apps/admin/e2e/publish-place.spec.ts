import { expect, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';
import { signIn } from './sign-in';

// Sprint 2 walkthrough (task 11): an editor creates a place, keeps it as a draft, comes back
// to it, completes it and publishes it, all through the panel. The place is archived at the
// end so runs against the dev database leave nothing public behind.

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

test('create a place, save it as a draft, come back, complete it and publish it', async ({
  page,
  request,
}) => {
  // The E2E prefix lets pnpm db:clean-e2e find it (D-060).
  const name = `E2E Recorrido ${String(Date.now())}`;
  const slug = name.toLowerCase().replaceAll(' ', '-');

  await signIn(page);
  // The superadmin may have more than one city (sprint 3): go straight to Cali's places.
  await page.goto('/cali/lugares');

  // Create: only the Spanish name, then save as a draft.
  await page.getByRole('link', { name: 'Nuevo lugar' }).click();
  await expect(page.getByText('Guarda el borrador para poder agregar fotos.')).toBeVisible(
    FIRST_LOAD,
  );
  await page.getByLabel('Nombre (Español)').fill(name);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page).toHaveURL(/\/cali\/lugares\/[0-9a-f-]{36}\?guardado=1$/, FIRST_LOAD);
  await expect(page.getByRole('status')).toHaveText('Guardado.');
  const pending = page.locator('#pending');
  await expect(pending.getByRole('link', { name: 'Falta: Resumen (Inglés)' })).toBeVisible();
  await expect(pending.getByText('Falta una foto real como portada')).toBeVisible();

  // Come back to it from the list.
  await page.getByRole('link', { name: 'Volver a lugares' }).click();
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row.getByText('Borrador')).toBeVisible();
  await row.getByRole('link', { name }).click();
  await expect(page.getByLabel('Nombre (Español)')).toHaveValue(name);

  // Publishing with things missing points at the list instead of calling the API.
  await page.getByRole('button', { name: 'Publicar' }).click();
  await expect(pending).toBeFocused();

  // Complete it: category, texts in both languages, location and a real photo as cover.
  await page.getByLabel('Categoría').selectOption({ label: 'Miradores' });
  await page.getByLabel('Nombre (Inglés)').fill(`Walkthrough ${name.slice(14)}`);
  for (const [field, es, en] of [
    ['Resumen', 'Un mirador de prueba', 'A test viewpoint'],
    ['Por qué ir', 'Para ver la ciudad', 'To see the city'],
    ['Cómo llegar', 'En bus', 'By bus'],
  ] as const) {
    await page.getByLabel(`${field} (Español)`).fill(es);
    await page.getByLabel(`${field} (Inglés)`).fill(en);
  }
  await page.getByLabel('Latitud').fill('3.4516');
  await page.getByLabel('Longitud').fill('-76.532');
  await page.getByRole('button', { name: 'Elegir de la biblioteca' }).click();
  await page.getByRole('button', { name: 'Agregar', exact: true }).first().click();
  await expect(page.getByText('Portada', { exact: true })).toBeVisible();
  await expect(page.getByText('Listo para publicar.')).toBeVisible();

  // The preview shows the page in both languages before publishing.
  await page.getByRole('button', { name: 'Vista previa' }).click();
  await expect(page.locator('article[lang="en"]').getByText('A test viewpoint')).toBeVisible();

  // Publish: it saves first, then publishes.
  await page.getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByRole('status')).toHaveText('El lugar quedó publicado.');
  await expect(page.getByText('Estado:').locator('..')).toContainText('Publicado');

  // The public API serves it, in English too.
  const publicPage = await request.get(`${API_URL}/v1/cali/places/${slug}?locale=en`);
  expect(publicPage.status()).toBe(200);
  expect(await publicPage.json()).toMatchObject({
    data: { name: `Walkthrough ${name.slice(14)}`, summary: 'A test viewpoint' },
  });

  // Clean up: archive it, which asks first, and it leaves the public site.
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByText('Estado:').locator('..')).toContainText('Archivado');
  expect((await request.get(`${API_URL}/v1/cali/places/${slug}`)).status()).toBe(404);
});
