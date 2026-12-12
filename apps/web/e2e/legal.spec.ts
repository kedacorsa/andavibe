import { expect, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';
import { expectAccessible } from './helpers';

// Task 7 of sprint 5: about, privacy and terms, linked from every footer, in both languages.

test('the footer leads to about, privacy and terms, in Spanish and English', async ({ page }) => {
  await page.goto('/es/cali');
  const footer = page.getByRole('navigation', { name: 'Información del sitio' });
  await footer.getByRole('link', { name: 'Privacidad' }).click();
  await expect(page).toHaveURL(/\/es\/privacidad$/, FIRST_LOAD);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Política de privacidad',
    FIRST_LOAD,
  );
  await expect(page.getByRole('heading', { name: 'Tus derechos' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('navigation', { name: 'Idioma' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/en\/privacy$/, FIRST_LOAD);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy', FIRST_LOAD);

  for (const [path, title] of [
    ['/en/terms', 'Terms of use'],
    ['/es/terminos', 'Términos de uso'],
    ['/es/acerca', 'Acerca de AndaVibe'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title, FIRST_LOAD);
    // A text that cannot be built shows its key or its placeholder instead.
    await expect(page.getByRole('main')).not.toContainText(/legal\.|\{email\}/);
    await expectAccessible(page);
  }
});
