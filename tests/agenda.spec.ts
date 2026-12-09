// Agenda: meses, filtros, ficha (abrir, foco atrapado, Esc, gesto), link compartible, .ics y WhatsApp prellenado.
import { test, expect, type Page } from '@playwright/test';
import { boot, goStep } from './helpers';

/** Avanza meses hasta encontrar un día con show y lo devuelve */
async function firstShowDay(page: Page) {
  for (let m = 0; m < 3; m++) {
    await expect(page.locator('[data-cal-status]')).not.toContainText('Cargando');
    const d = page.locator('#agenda .day.has-ev').first();
    if (await d.count()) return d;
    await page.locator('[data-cal-next]').click();
  }
  throw new Error('no hay shows en tres meses');
}
const sheet = (page: Page) => page.locator('[data-sheet]');

test('abrir la ficha, foco atrapado, Esc la cierra y el foco vuelve', async ({ page }) => {
  const issues = await boot(page);
  await goStep(page, 'agenda');
  const day = await firstShowDay(page);
  const dayKey = await day.getAttribute('data-day');
  await day.click();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await expect(page).toHaveURL(/#show=/);
  const title = (await page.locator('#sheet-title').textContent())!.trim();
  expect(title.length).toBeGreaterThan(2);
  // foco atrapado: con Tab nunca sale del panel
  for (let k = 0; k < 14; k++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), `tab ${k}`).toBe(true);
  }
  // WhatsApp prellenado con el show
  const wa = await page.locator('[role="dialog"] a[href*="wa.me"]').first().getAttribute('href');
  expect(decodeURIComponent(wa!)).toContain(title.split('\n')[0].slice(0, 12));
  await page.keyboard.press('Escape');
  await expect(sheet(page)).not.toHaveClass(/is-open/);
  await expect(page).not.toHaveURL(/#show=/);
  expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.day)).toBe(dayKey);
  expect(issues).toEqual([]);
});

test('el .ics se descarga y es válido', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda');
  await (await firstShowDay(page)).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ics]').first().click()]);
  expect(dl.suggestedFilename()).toMatch(/^whiskey-.+\.ics$/);
  const text = await (await import('node:fs/promises')).readFile((await dl.path())!, 'utf8');
  expect(text).toContain('BEGIN:VCALENDAR');
  expect(text).toMatch(/DTSTART[^:]*:\d{8}T\d{6}/);
  expect(text).toContain('SUMMARY:');
});

test('link compartible #show=… abre la ficha de ese show', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda');
  await (await firstShowDay(page)).click();
  const url = page.url();
  const title = await page.locator('#sheet-title').textContent();
  const fresh = await page.context().newPage();
  await fresh.goto(url, { waitUntil: 'networkidle' });
  await expect(fresh.locator('[data-sheet]')).toHaveClass(/is-open/);
  await expect(fresh.locator('#sheet-title')).toHaveText(title!);
  await expect(fresh.locator('html')).toHaveAttribute('data-at', 'agenda');
});

test('filtros por tipo: solo quedan shows de ese tipo, y el vacío ofrece ver todo', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda');
  await firstShowDay(page);
  const chips = page.locator('[data-cal-types] [data-type]');
  const n = await chips.count();
  expect(n).toBeGreaterThan(2);
  for (let i = 1; i < n; i++) {
    const chip = chips.nth(i);
    const type = await chip.getAttribute('data-type');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    const kinds = await page.$$eval('#agenda .day.has-ev .ico--type', (ms) => [...new Set(ms.map((m) => [...m.classList].find((c) => c.startsWith('ico--') && c !== 'ico--type')!.slice(5)))]);
    for (const k of kinds) expect(k, `filtro ${type}`).toBe(type);
    if (!kinds.length) await expect(page.locator('[data-cal-status] [data-clear]')).toBeVisible();
  }
  await chips.first().click();
  await expect(page.locator('#agenda .day.has-ev').first()).toBeVisible();
});

test('mobile: la ficha se cierra arrastrando hacia abajo', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch || (info.project.use.viewport?.width ?? 0) > 700, 'bottom sheet: teléfonos');
  await boot(page);
  const synth = await page.evaluate(() => { try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); return true; } catch { return false; } });
  test.skip(!synth, 'WebKit de escritorio no deja sintetizar toques (el gesto se prueba en Chromium mobile)');
  await goStep(page, 'agenda');
  await (await firstShowDay(page)).tap();
  await expect(sheet(page)).toHaveClass(/is-open/);
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    const grip = document.querySelector('[data-sheet-grip]')!, r = grip.getBoundingClientRect();
    const t = (y: number) => [new Touch({ identifier: 3, target: grip, clientX: r.left + 10, clientY: y })];
    grip.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: t(r.top), changedTouches: t(r.top) }));
    for (let k = 1; k <= 8; k++) grip.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: t(r.top + k * 40), changedTouches: t(r.top + k * 40) }));
    grip.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: t(r.top + 320) }));
  });
  await expect(sheet(page)).not.toHaveClass(/is-open/);
});

test('cambiar de mes con las flechas', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda');
  const title = page.locator('[data-cal-title]');
  const t0 = await title.textContent();
  await page.locator('[data-cal-next]').click();
  await expect(title).not.toHaveText(t0!);
  await page.locator('[data-cal-prev]').click();
  await expect(title).toHaveText(t0!);
});
