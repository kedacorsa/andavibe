import { base32Decode, generateTotp, TOTP_STEP_SECONDS } from '@andavibe/shared/totp';
import { expect, type Page } from '@playwright/test';
import { FIRST_LOAD } from './first-load';

/** The dev superadmin of the seed (D-033, D-037). Values only work against localhost. */
function superadmin() {
  const password = process.env.SEED_SUPERADMIN_PASSWORD;
  const secret = process.env.SEED_SUPERADMIN_TOTP_SECRET;
  if (!password || !secret) {
    throw new Error(
      'Set SEED_SUPERADMIN_PASSWORD and SEED_SUPERADMIN_TOTP_SECRET (packages/db/.env)',
    );
  }
  return { email: 'superadmin@andavibe.test', password, key: base32Decode(secret) };
}

const STEP_MS = TOTP_STEP_SECONDS * 1000;

/** Sends a code and tells whether it got in or was refused. */
async function tryCode(page: Page, code: string): Promise<'in' | 'refused'> {
  await page.getByLabel('Código').fill(code);
  await page.getByRole('button', { name: 'Verificar' }).click();
  return Promise.race([
    page.waitForURL((url) => !url.pathname.startsWith('/ingresar')).then(() => 'in' as const),
    // The text of a refused code. Next.js also has an alert role, for route changes.
    page
      .getByText('El código no es válido')
      .waitFor()
      .then(() => 'refused' as const),
  ]);
}

/**
 * Signs in with password and two-factor code, as a person would. A code is accepted once
 * (D-037), and runs close together may have used the current and next steps already: then
 * it waits for the next 30-second step, as a person would wait for a new code.
 */
export async function signIn(page: Page): Promise<void> {
  const { email, password, key } = superadmin();
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/ingresar\/verificar$/, FIRST_LOAD);

  if ((await tryCode(page, generateTotp(key))) === 'in') return;
  if ((await tryCode(page, generateTotp(key, Date.now() + STEP_MS))) === 'in') return;
  await page.waitForTimeout(STEP_MS - (Date.now() % STEP_MS) + 1_000);
  if ((await tryCode(page, generateTotp(key, Date.now() + STEP_MS))) === 'in') return;
  throw new Error('Two-factor code refused three times');
}
