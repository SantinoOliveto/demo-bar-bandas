// Un solo paso de reserva, al final: dos botones a WhatsApp, entra entero en pantalla y todo lo que invita a reservar
// (el "Reservar" del header, los links viejos a #mesa) lleva ahí.
import { test, expect } from '@playwright/test';
import { boot, goStep, STEPS } from './helpers';

test('un solo paso de reserva, con los dos botones a WhatsApp y sus mensajes', async ({ page }) => {
  await boot(page);
  await expect(page.locator('#mesa')).toHaveCount(0);
  await expect(page.locator('[data-dot]')).toHaveCount(STEPS.length);
  expect(await page.$$eval('[data-step]', (s) => s.map((e) => e.id))).toEqual([...STEPS]);
  const btns = await page.$$eval('#reservar .cta__ctas a', (as) => as.map((a) => ({
    text: a.textContent!.trim(), href: decodeURIComponent((a as HTMLAnchorElement).href), target: a.getAttribute('target'), main: !a.classList.contains('btn--sec'),
  })));
  expect(btns.map((b) => b.text)).toEqual(['Reservar mesa', 'Consultar por un cumple o evento']);
  expect(btns.map((b) => b.main)).toEqual([true, false]);
  expect(btns[0].href).toMatch(/^https:\/\/wa\.me\/\d+\?text=.*reservar una mesa/);
  expect(btns[1].href).toMatch(/^https:\/\/wa\.me\/\d+\?text=.*festejar un cumple/);
  for (const b of btns) expect(b.target).toBe('_blank');
});

test('el "Reservar" del header y los links viejos a #mesa llevan al paso final', async ({ page }) => {
  await boot(page);
  await page.click('.nav__cta');
  await expect(page.locator('html')).toHaveAttribute('data-at', 'reservar');
  await page.goto('about:blank');
  await page.goto('/#mesa'); // carga nueva, como un link viejo desde afuera
  await page.waitForSelector('html.is-loaded');
  await expect(page.locator('html')).toHaveAttribute('data-at', 'reservar');
  expect(new URL(page.url()).hash).toBe('#reservar');
});

for (const [w, h] of [[360, 640], [390, 844], [1440, 900]]) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    test('el paso final entra entero, sin scroll interno, con los dos botones a la vista', async ({ page }, info) => {
      test.skip(info.project.name !== (w > 900 ? 'desktop' : 'mobile'), 'una pasada por tamaño');
      await boot(page);
      await goStep(page, 'reservar');
      const r = await page.$eval('#reservar', (s) => ({
        scroll: s.scrollHeight - s.clientHeight,
        btns: [...s.querySelectorAll('.cta__ctas .btn')].map((b) => { const q = b.getBoundingClientRect(); return { top: q.top, bottom: q.bottom, left: q.left, right: q.right }; }),
      }));
      expect(r.scroll, 'scroll interno').toBeLessThanOrEqual(0);
      expect(r.btns).toHaveLength(2);
      for (const b of r.btns) {
        expect(b.top).toBeGreaterThanOrEqual(0);
        expect(b.bottom).toBeLessThanOrEqual(h);
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(w);
      }
    });
  });
}
