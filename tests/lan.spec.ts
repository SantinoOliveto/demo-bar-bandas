// La web vista desde otra máquina de la red (como un teléfono): por la IP local y no por localhost,
// en dev y en el build de producción, y la versión sin JS. Si la PC no tiene IP de red local, se saltea.
import { test, expect } from '@playwright/test';
import { networkInterfaces } from 'node:os';

const ip = Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(n.address))?.address;
const SERVERS = [['dev', 5180], ['build', 4180]] as const;

test.describe('desde la IP de la red local', () => {
  test.skip(!ip, 'sin IP de red local');
  test.skip(({ hasTouch }) => hasTouch, 'una sola vez: proyecto desktop');

  for (const [name, port] of SERVERS) {
    test(`${name}: carga con estilos, logo, datos y sin errores`, async ({ page }) => {
      const bad: string[] = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') bad.push(m.text()); });
      page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
      await page.goto(`http://${ip}:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('html.is-loaded');
      const r = await page.evaluate(() => ({
        nav: getComputedStyle(document.querySelector('.nav')!).position,
        font: getComputedStyle(document.body).fontFamily,
        logo: (document.querySelector('.nav__logo img') as HTMLImageElement).naturalWidth,
      }));
      expect(r.nav, 'el CSS cargó').toBe('fixed');
      expect(r.font).toContain('Geist');
      expect(r.logo, 'el logo cargó').toBeGreaterThan(0);
      await page.evaluate(() => { location.hash = '#agenda'; });
      await expect(page.locator('#agenda .day.has-ev').first()).toBeVisible({ timeout: 15_000 }).catch(async () => {
        await page.locator('[data-cal-next]').click();
        await expect(page.locator('#agenda .day.has-ev').first()).toBeVisible();
      });
      expect(bad).toEqual([]);
    });
  }

  test('build sin JS: se ve con estilo y el hero no queda tapado', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`http://${ip}:4180/`, { waitUntil: 'networkidle' });
    const r = await page.evaluate(() => ({
      nav: getComputedStyle(document.querySelector('.nav')!).position,
      title: document.querySelector('.hero__title')?.textContent?.trim(),
      loader: getComputedStyle(document.querySelector('.loader')!).display,
      // ningún velo de otro paso puede quedar encima del hero
      veils: [...document.querySelectorAll('[data-step]')].map((s) => getComputedStyle(s, '::before').position),
    }));
    expect(r.nav).toBe('fixed');
    expect(r.title).toContain('Pedite una pinta');
    expect(r.loader, 'sin JS el loader no puede tapar la página').toBe('none');
    expect(new Set(r.veils)).toEqual(new Set(['absolute']));
    await ctx.close();
  });
});
