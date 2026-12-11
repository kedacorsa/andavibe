import { expect, test } from '@playwright/test';
import { FIRST_LOAD } from './first-load';

// Task 10 of sprint 5: Chrome on desktop can install the site (D-083). Phones need HTTPS and are
// checked in sprint 7.

test('Chrome finds the site installable, with its icons', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Installing on a phone is confirmed with HTTPS in sprint 7 (D-083)');

  await page.goto('/es/cali');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
    FIRST_LOAD,
  );

  const cdp = await page.context().newCDPSession(page);
  await expect
    .poll(async () => {
      const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
      return installabilityErrors.map((error) => error.errorId);
    }, FIRST_LOAD)
    .toEqual([]);

  const manifest = (await (await page.request.get('/manifest.webmanifest')).json()) as {
    display: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    const res = await page.request.get(icon.src);
    expect(res.status(), icon.src).toBe(200);
    expect(res.headers()['content-type']).toBe('image/png');
  }
  expect(manifest.icons.map((icon) => icon.purpose)).toContain('maskable');
});
