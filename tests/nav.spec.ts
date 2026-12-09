// Navegación por pasos: un gesto = un paso, nunca dos, nunca a medias; teclado, rueda, swipe, puntos y links.
import { test, expect, type Page } from '@playwright/test';
import { boot, stepIndex, STEPS } from './helpers';

const LAST = STEPS.length - 1;
const settled = async (page: Page, i: number) => {
  await expect.poll(() => stepIndex(page)).toBe(i);
  await expect(page.locator('html')).toHaveAttribute('data-at', STEPS[i]);
  await page.waitForTimeout(1100); // fin de la transición: recién ahí acepta otro gesto
};

/** swipe vertical con eventos touch reales sobre el paso activo */
const swipe = (page: Page, dy: number) => page.evaluate((dy) => {
  const el = document.querySelector('[data-step].is-active h1, [data-step].is-active h2, [data-step].is-active p') ?? document.body;
  const t = (y: number) => [new Touch({ identifier: 7, target: el, clientX: 200, clientY: y })];
  const y0 = innerHeight * 0.6;
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: t(y0), changedTouches: t(y0) }));
  for (let k = 1; k <= 6; k++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: t(y0 - (dy * k) / 6), changedTouches: t(y0 - (dy * k) / 6) }));
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: t(y0 - dy) }));
}, dy);

test('teclado: flechas, AvPág, espacio, Inicio y Fin', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'teclado físico: desktop');
  await boot(page);
  await page.keyboard.press('ArrowDown'); await settled(page, 1);
  await page.keyboard.press('PageDown'); await settled(page, 2);
  await page.locator('body').click({ position: { x: 5, y: 450 } }); // foco fuera de un botón (el espacio activa botones)
  await page.keyboard.press(' '); await settled(page, 3);
  await page.keyboard.press('ArrowUp'); await settled(page, 2);
  await page.keyboard.press('End'); await settled(page, LAST);
  await page.keyboard.press('Home'); await settled(page, 0);
});

test('dos teclas seguidas durante la transición avanzan un solo paso', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'teclado físico: desktop');
  await boot(page);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await settled(page, 1);
});

/** gesto de trackpad real: eventos cada 16 ms durante `ms`, con la cola de inercia que se va apagando */
const inertia = (page: Page, dir: number, ms: number) => page.evaluate(([dir, ms]) => new Promise<void>((done) => {
  const t0 = performance.now();
  const tick = () => {
    const t = (performance.now() - t0) / ms;
    if (t >= 1) return done();
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2) ?? document.body;
    el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: dir * Math.max(2, 60 * (1 - t) ** 2) }));
    setTimeout(tick, 16);
  };
  tick();
}), [dir, ms]);

test('rueda: un gesto con inercia larga es un solo paso', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'rueda: desktop');
  await boot(page);
  await inertia(page, 1, 1800); // la cola dura más que la transición: no tiene que disparar un segundo paso
  await settled(page, 1);
  await page.waitForTimeout(300); // el gesto terminó
  await inertia(page, -1, 300);
  await settled(page, 0);
});

test('swipe: un gesto es un paso, y un toque corto no cambia de paso', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, 'swipe: touch');
  await boot(page);
  const synth = await page.evaluate(() => { try { new Touch({ identifier: 1, target: document.body, clientX: 0, clientY: 0 }); return true; } catch { return false; } });
  test.skip(!synth, 'WebKit de escritorio no deja sintetizar toques (el swipe se prueba en Chromium mobile y tablet)');
  await swipe(page, 20); await page.waitForTimeout(400);
  expect(await stepIndex(page)).toBe(0);
  await swipe(page, 260); await settled(page, 1);
  await swipe(page, 260); await settled(page, 2);
  await swipe(page, -260); await settled(page, 1);
});

test('puntos del indicador y links del header', async ({ page }, info) => {
  await boot(page);
  const dots = page.locator('[data-dot]');
  if (await dots.first().isVisible()) { await dots.nth(4).click(); await settled(page, 4); }
  const navLink = page.locator('[data-nav] a[href="#agenda"]').filter({ visible: true });
  if (await navLink.count()) { await navLink.first().click(); await settled(page, STEPS.indexOf('agenda')); }
  void info;
});

for (const id of ['agenda', 'carta', 'faq', 'datos'] as const) {
  test(`deep link #${id}`, async ({ page }) => {
    await boot(page, `/#${id}`);
    expect(await stepIndex(page)).toBe(STEPS.indexOf(id));
    await expect(page.locator(`#${id}`)).toHaveClass(/is-active/);
    await expect(page.locator(`#${id}`)).toBeVisible();
  });
}

test('cambiar el hash lleva al paso; los pasos no llenan el historial', async ({ page }) => {
  await boot(page);
  const len = await page.evaluate(() => history.length);
  await page.evaluate(() => { location.hash = '#faq'; });
  await settled(page, STEPS.indexOf('faq'));
  await page.evaluate(() => (window as any).__steps.go(2));
  await settled(page, 2);
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(len + 1);
});

test('scroll interno: la lista se mueve y recién en el borde cambia de paso', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'rueda: desktop');
  await page.setViewportSize({ width: 1024, height: 520 }); // que la carta no entre entera
  await boot(page, '/#carta');
  await page.waitForTimeout(1800); // fin de la entrada (la lista se mueve mientras entra)
  const list = page.locator('#carta [data-scroll]').filter({ visible: true }).first();
  const scrollable = await list.evaluate((e) => e.scrollHeight > e.clientHeight + 4);
  test.skip(!scrollable, 'la carta entra entera en este tamaño');
  const box = (await list.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 200); await page.waitForTimeout(400);
  expect(await stepIndex(page)).toBe(STEPS.indexOf('carta'));
  expect(await list.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
  // hasta el fondo (varios gestos), y un gesto nuevo cambia de paso
  for (let k = 0; k < 20 && (await list.evaluate((e) => e.scrollTop + e.clientHeight < e.scrollHeight - 2)); k++) { await page.mouse.wheel(0, 400); await page.waitForTimeout(260); }
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 120);
  await settled(page, STEPS.indexOf('carta') + 1);
});
