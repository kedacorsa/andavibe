import { type APIRequestContext, expect, test } from '@playwright/test';
import { routing } from '../src/i18n/routing';
import { REVALIDATE_SECRET, WEB_URL } from './settings';

// Criterion of sprint 5: content pages come from the cache, with a session and without one, and
// a CDN may store them (docs/08-escalabilidad.md, D-089).

type Locale = (typeof routing.locales)[number];
type CityPathname = Extract<keyof typeof routing.pathnames, `/[city]${string}`>;

/** Not content: the search reads `?q=` and Guardados is the visitor's (docs/04-pantallas.md). */
const NOT_CACHED: CityPathname[] = ['/[city]/search', '/[city]/saved'];

/** Seconds of each page (docs/04-pantallas.md). */
const SECONDS: Partial<Record<CityPathname, number>> = {
  '/[city]': 600,
  '/[city]/places': 600,
  '/[city]/places/[slug]': 3600,
  '/[city]/routes': 3600,
  '/[city]/routes/[slug]': 3600,
  '/[city]/getaways': 3600,
  '/[city]/getaways/[slug]': 3600,
  '/[city]/map': 600,
};

/** One published item of the seed per detail page. */
const SLUGS: Partial<Record<CityPathname, string>> = {
  '/[city]/places/[slug]': 'cristo-rey',
  '/[city]/routes/[slug]': 'cali-en-un-dia',
  '/[city]/getaways/[slug]': 'la-cumbre',
};

function address(pathname: CityPathname, locale: Locale): string {
  const names = routing.pathnames[pathname];
  const path = typeof names === 'string' ? names : names[locale];
  const slug = SLUGS[pathname];
  if (path.includes('[slug]') && !slug) throw new Error(`Add a slug for ${pathname}`);
  return `/${locale}${path.replace('[city]', 'cali').replace('[slug]', slug ?? '')}`;
}

// From the routing, so a page added later is checked without touching this file.
const pages = (Object.keys(routing.pathnames) as (keyof typeof routing.pathnames)[])
  .filter((pathname): pathname is CityPathname => pathname.startsWith('/[city]'))
  .filter((pathname) => !NOT_CACHED.includes(pathname))
  .flatMap((pathname) =>
    routing.locales.map((locale) => ({
      path: address(pathname, locale),
      seconds: SECONDS[pathname],
    })),
  );

const SESSION = { cookie: 'av_session=someone-signed-in; NEXT_LOCALE=en' };

async function expectCacheable(request: APIRequestContext, path: string, seconds?: number) {
  // The first visit may generate the page; from then on everyone gets the stored one.
  await request.get(path);
  const anonymous = await request.get(path);
  const signedIn = await request.get(path, { headers: SESSION });

  for (const res of [anonymous, signedIn]) {
    const headers = res.headers();
    expect(res.status()).toBe(200);
    expect(headers['cache-control']).not.toMatch(/no-store|no-cache|private/);
    expect(headers['cache-control']).toMatch(
      seconds ? new RegExp(`s-maxage=${String(seconds)}\\b`) : /s-maxage=\d+/,
    );
    expect(headers['x-nextjs-cache']).toBe('HIT');
    // A shared cache does not store an answer that sets a cookie or changes with them.
    expect(headers['set-cookie']).toBeUndefined();
    expect(headers.vary ?? '').not.toMatch(/cookie|\*/i);
  }
  expect(await signedIn.text()).toBe(await anonymous.text());
}

for (const { path, seconds } of pages) {
  test(`${path} is served from the cache`, async ({ request }) => {
    await expectCacheable(request, path, seconds);
  });
}

test('the pages that are not content still answer', async ({ request }) => {
  for (const path of ['/es/cali/buscar?q=gato', '/en/cali/saved', '/es/ingresar']) {
    expect((await request.get(path)).status()).toBe(200);
  }
});

test('a filtered list and the next page of a list are cached too', async ({ request }) => {
  await expectCacheable(request, '/es/cali/lugares?zone=downtown&free=1', 600);
  await expectCacheable(request, '/en/cali/places?category=museum', 600);

  const first = await request.get('http://localhost:4000/v1/cali/places?kind=place&limit=2');
  const { page } = (await first.json()) as { page: { nextCursor: string } };
  expect(page.nextCursor).toBeTruthy();
  await expectCacheable(request, `/es/cali/lugares?cursor=${page.nextCursor}`, 600);
});

test('a filtered list does not answer with the plain one', async ({ request }) => {
  const all = await (await request.get('/es/cali/lugares')).text();
  const filtered = await (await request.get('/es/cali/lugares?category=museum')).text();
  expect(all).toContain('/es/cali/lugares/la-ermita"');
  expect(filtered).toContain('/es/cali/lugares/museo-la-tertulia"');
  expect(filtered).not.toContain('/es/cali/lugares/la-ermita"');
  // Only the proxy writes the internal address; any other spelling is not a page.
  expect((await request.get('/es/cali/places/list/free%3D1%26zone%3Ddowntown')).status()).toBe(404);
});

test('a published change reaches the next visit', async ({ request }) => {
  const path = '/es/cali/lugares/cristo-rey';
  await request.get(path);
  expect((await request.get(path)).headers()['x-nextjs-cache']).toBe('HIT');

  const res = await request.post('/api/revalidate', {
    headers: { authorization: `Bearer ${REVALIDATE_SECRET}` },
    data: { tags: ['cali:content'] },
  });
  expect(res.status()).toBe(200);

  expect((await request.get(path)).headers()['x-nextjs-cache']).not.toBe('HIT');
  expect((await request.get(path)).headers()['x-nextjs-cache']).toBe('HIT');
});

test('cached pages start in the browser without errors and keep their links', async ({ page }) => {
  const errors: string[] = [];
  // A different text on the server and in the browser also lands here.
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && res.url().startsWith(WEB_URL)) {
      errors.push(`${String(res.status())} ${res.url()}`);
    }
  });
  // The API only accepts the browser from its usual ports; here nobody is signed in.
  await page.route('http://localhost:4000/**', (route) =>
    route.fulfill({ status: 401, headers: { 'access-control-allow-origin': WEB_URL } }),
  );
  const language = page.getByRole('navigation', { name: 'Idioma' }).getByRole('link');
  const menu = page.getByRole('navigation', { name: 'Navegación principal' });

  for (const [path, english] of [
    ['/es/cali', '/en/cali'],
    ['/es/cali/lugares', '/en/cali/places'],
    ['/es/cali/lugares/cristo-rey', '/en/cali/places/cristo-rey'],
    ['/es/cali/rutas/cali-en-un-dia', '/en/cali/routes/cali-en-un-dia'],
    ['/es/cali/escapadas', '/en/cali/getaways'],
    ['/es/cali/mapa', '/en/cali/map'],
    ['/es/acerca', '/en/about'],
  ] as const) {
    await page.goto(path);
    await expect(language).toHaveAttribute('href', english);
  }

  // From a filtered list to the plain one and back, without loading the site again.
  const cards = page.getByRole('region', { name: 'Lugares' }).getByRole('listitem');
  await page.goto('/es/cali/lugares');
  const total = await cards.count();
  await page.getByLabel('Categoría').selectOption('museum');
  await page.getByRole('button', { name: 'Filtrar' }).click();
  await expect(page).toHaveURL(/category=museum/);
  await expect(menu.locator('[aria-current="page"]')).toHaveText('Lugares');
  await expect(cards.first()).toContainText('Tertulia');
  const filtered = await cards.count();
  expect(filtered).toBeLessThan(total);

  await page.getByRole('link', { name: 'Quitar filtros' }).first().click();
  await expect(page).toHaveURL(/\/es\/cali\/lugares$/);
  await expect(cards).toHaveCount(total);
  await page.goBack();
  await expect(page).toHaveURL(/category=museum/);
  await expect(cards).toHaveCount(filtered);

  expect(errors).toEqual([]);
});
