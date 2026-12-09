// Loader y entrada, respaldo sin 3D, recorrido de "La casa", FAQ, footer vivo y vista previa al compartir.
import { test, expect } from '@playwright/test';
import { boot, goStep, STEPS } from './helpers';

test('loader: progreso real y aria-busy; al irse, el 3D ya está en vivo, sin la imagen de respaldo en el medio', async ({ page }) => {
  const fallback: string[] = [];
  page.on('request', (r) => { if (/\/renders\/(hero|stage)-/.test(r.url())) fallback.push(r.url()); });
  await page.goto('/');
  const bar = page.locator('[data-loader]');
  await expect(bar).toHaveAttribute('role', 'progressbar');
  await expect(page.locator('#main')).toHaveAttribute('aria-busy', 'true');
  await page.waitForSelector('html.is-loaded', { timeout: 30_000 });
  await expect(bar).toHaveAttribute('aria-valuenow', '100');
  await expect(page.locator('#main')).not.toHaveAttribute('aria-busy', /.*/);
  const live = await page.evaluate(() => document.documentElement.classList.contains('is-live'));
  test.skip(!live, 'sin WebGL2: queda la imagen');
  expect(fallback, 'la imagen de respaldo y los pósters no se piden en la entrada normal').toEqual([]);
  // los shaders de TODOS los pasos ya están compilados: recorrer la página no agrega programas
  const programs = () => page.evaluate(() => (window as any).__heroStats().programs as number);
  const before = await programs();
  for (const id of STEPS.slice(1)) await goStep(page, id);
  expect(await programs(), 'ningún paso compila shaders la primera vez que aparece').toBe(before);
});

test('respaldo: sin 3D la página entra igual, con la imagen del hero', async ({ page }) => {
  await page.goto('/?no3d');
  await page.waitForSelector('html.is-loaded', { timeout: 15_000 });
  await expect(page.locator('html')).not.toHaveClass(/is-live/);
  await expect(page.locator('#inicio .hero__title')).toBeVisible();
  await expect.poll(() => page.$eval('.stage__hero img', (i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
});

test('La casa: la cámara recorre los planos en loop, ~2,9 s por plano', async ({ page }) => {
  await boot(page);
  await goStep(page, 'la-casa');
  const y0 = await page.evaluate(() => (window as any).__stage.y as number);
  await page.waitForTimeout(1450);
  const y1 = await page.evaluate(() => (window as any).__stage.y as number);
  // TOUR (0,75) repartido en 4 tramos de 2,9 s: 0,75 / 11,6 s ≈ 0,065 por segundo
  expect(y1 - y0).toBeGreaterThan(0.06);
  expect(y1 - y0).toBeLessThan(0.14);
});

test('FAQ: una abierta por vez, con región accesible, y entra en el paso', async ({ page }) => {
  await boot(page);
  await goStep(page, 'faq');
  const q = page.locator('.faq__q');
  await q.nth(0).click();
  await expect(q.nth(0)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#faq-a-0')).toBeVisible();
  await q.nth(2).click();
  await expect(q.nth(2)).toHaveAttribute('aria-expanded', 'true');
  await expect(q.nth(0)).toHaveAttribute('aria-expanded', 'false');
  await page.waitForTimeout(800);
  const fits = await page.$eval('[data-faq]', (el) => el.scrollHeight <= el.clientHeight + 2);
  const h = page.viewportSize()!.height;
  test.skip(h < 700, 'en pantallas muy bajas la lista scrollea adentro');
  expect(fits, 'con una respuesta abierta la lista entra sin scroll').toBe(true);
  const box = await q.nth(1).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(48);
});

test('footer: un solo logo, próxima fecha y redes accesibles', async ({ page }) => {
  await boot(page);
  await goStep(page, 'datos');
  await expect.poll(() => page.$eval('.nav__logo', (e) => getComputedStyle(e).visibility)).toBe('hidden');
  await expect(page.locator('#datos .footer__logo img')).toBeVisible();
  const next = page.locator('[data-next] a');
  await expect(next).toHaveAttribute('href', /^#show=/);
  await expect(page.locator('[data-maps]')).toHaveAttribute('href', /maps\.google\.com/);
  for (const a of await page.locator('[data-social] a').all()) {
    await expect(a).toHaveAttribute('aria-label', /de Whiskey Resto Bar$/);
    const b = await a.boundingBox();
    expect(b!.width).toBeGreaterThanOrEqual(48); expect(b!.height).toBeGreaterThanOrEqual(48);
  }
  await next.click();
  await expect(page.locator('[data-sheet]')).toHaveClass(/is-open/);
});

test('vista previa al compartir y datos estructurados', async ({ page }) => {
  await page.goto('/');
  const meta = (p: string) => page.locator(`meta[property="${p}"], meta[name="${p}"]`).getAttribute('content');
  expect(await meta('og:image')).toMatch(/og\.jpg$/);
  expect(await meta('og:image:width')).toBe('1200');
  expect(await meta('twitter:card')).toBe('summary_large_image');
  expect(await meta('theme-color')).toBe('#070504');
  await expect(page).toHaveTitle(/Whiskey.*Castelar/);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld['@type']).toBe('BarOrPub');
  expect(ld.address.streetAddress).toBe('Carlos Casares 970');
  expect(ld.openingHoursSpecification[0].dayOfWeek).toEqual(['Thursday', 'Friday', 'Saturday']);
  const r = await page.request.get('/og.jpg');
  expect(r.ok()).toBe(true);
  expect((await r.body()).length).toBeLessThan(300 * 1024);
});
