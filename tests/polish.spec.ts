// Rebote antes de cambiar de paso, bordes de los botones, íconos de la Agenda y niveles de calidad.
import { test, expect, type Page } from '@playwright/test';
import { boot, goStep, STEPS, type StepId } from './helpers';
import { pickTier, tierSettings, lower } from '../src/scene/quality';

// ---------- rebote: ningún paso desborda; un swipe va directo al paso siguiente ----------
const SIZES = [[360, 640], [390, 844], [430, 932]] as const;

test('ningún paso tiene scroll propio (solo las listas marcadas con data-scroll)', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, 'tamaños de teléfono');
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await boot(page);
    await page.evaluate(() => document.fonts.ready); // el layout final (con carga, el loader puede soltar antes)
    for (const id of STEPS) {
      await goStep(page, id);
      const extra = await page.$eval(`#${id}`, (s) => s.scrollHeight - s.clientHeight);
      expect(extra, `${id} a ${w}×${h} desborda ${extra}px: el primer swipe lo consumiría`).toBeLessThanOrEqual(0);
    }
  }
});

/** swipe con toques reales (CDP): el navegador hace su scroll nativo si puede, como en un teléfono */
async function realSwipe(page: Page, x: number, y0: number, y1: number) {
  const cdp = await page.context().newCDPSession(page);
  const pt = (y: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(y0) });
  for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(y0 + ((y1 - y0) * k) / 8) }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

for (const id of ['reservar'] as StepId[]) {
  test(`${id}: el swipe pasa de paso sin mover antes el contenido`, async ({ page, browserName }, info) => {
    test.skip(!info.project.use.hasTouch || browserName !== 'chromium', 'toques reales por CDP: Chromium táctil');
    await boot(page);
    await goStep(page, id);
    const sel = `#${id} [data-in]:not([aria-hidden="true"])`;
    // muestras cuadro a cuadro hasta que arranca el cambio de paso: scroll del paso y posición del contenido
    const sampled = page.evaluate(([id, sel]) => new Promise<{ scroll: number; top: number }[]>((done) => {
      const out: { scroll: number; top: number }[] = []; const step = document.getElementById(id)!; const el = document.querySelector(sel)!;
      const t0 = performance.now();
      const f = () => {
        if (document.documentElement.dataset.at !== id || performance.now() - t0 > 2500) return done(out);
        out.push({ scroll: step.scrollTop, top: el.getBoundingClientRect().top });
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }), [id, sel] as const);
    await realSwipe(page, 200, 600, 260);
    const s = await sampled;
    expect(await page.locator('html').getAttribute('data-at'), 'un swipe tiene que cambiar de paso').not.toBe(id);
    expect(s.length).toBeGreaterThan(0);
    expect(Math.max(...s.map((x) => x.scroll)), 'el paso scrolleó antes de cambiar').toBe(0);
    expect(Math.max(...s.map((x) => Math.abs(x.top - s[0].top))), 'el contenido se movió antes de cambiar').toBeLessThanOrEqual(0.5);
  });
}

// ---------- botones: lámpara adentro del botón y línea con extremos desvanecidos ----------
test('los botones no recortan la lámpara ni terminan la línea en seco', async ({ page }) => {
  await boot(page);
  for (const id of ['reservar'] as StepId[]) {
    await goStep(page, id);
    const r = await page.$$eval(`#${id} .btn`, (bs) => bs.map((b) => {
      const lamp = getComputedStyle(b, '::before'), line = getComputedStyle(b, '::after');
      return { lampLeft: parseFloat(lamp.left), lampShown: lamp.display !== 'none', mask: line.maskImage || line.webkitMaskImage || '', overflow: getComputedStyle(b).overflow };
    }));
    for (const b of r) {
      if (b.lampShown) expect(b.lampLeft, 'la lámpara empieza adentro del botón').toBeGreaterThanOrEqual(0);
      expect(b.mask, 'la línea se desvanece en los extremos').toContain('gradient');
      expect(b.overflow, 'nada recorta el brillo').toBe('visible');
    }
  }
});

// ---------- íconos de la Agenda ----------
test('la agenda usa íconos de tipo en filtros, celdas y ficha', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda');
  for (const t of ['musica-en-vivo', 'stand-up', 'teatro', 'festival', 'cultural']) {
    await expect(page.locator(`[data-cal-types] [data-type="${t}"] svg.ico--${t}`)).toHaveCount(1);
  }
  let day = page.locator('#agenda .day.has-ev').first();
  for (let m = 0; m < 2 && !(await day.count()); m++) { await page.locator('[data-cal-next]').click(); day = page.locator('#agenda .day.has-ev').first(); }
  const icons = await day.locator('svg.ico--type').count();
  expect(icons, 'hasta dos íconos por día').toBeGreaterThan(0);
  expect(icons).toBeLessThanOrEqual(2);
  expect(await day.getAttribute('aria-label'), 'el tipo está en el nombre accesible').toMatch(/Música en vivo|Stand-up|Teatro|Festival|Cultural/);
  await day.click();
  await expect(page.locator('[role="dialog"] figcaption svg.ico--type')).toHaveCount(1);
});

// ---------- niveles de calidad ----------
test('reglas de los niveles: bajan efectos y resolución, nunca suben', () => {
  for (const lite of [true, false]) {
    const [lo, me, hi] = (['low', 'medium', 'high'] as const).map((t) => tierSettings(t, lite, 3));
    expect(lo.maxDpr).toBeLessThan(me.maxDpr); expect(me.maxDpr).toBeLessThanOrEqual(hi.maxDpr);
    expect(lo.dust).toBeLessThan(me.dust); expect(me.dust).toBeLessThanOrEqual(hi.dust);
    expect(lo.shadows).toBe(false);
    if (lite) expect(lo.cones).toBe(false); // en desktop los conos quedan: casi no cuestan
    expect(lo.restFps).toBeGreaterThanOrEqual(30); // el nivel bajo nunca apunta a menos de 30 fps
  }
  expect(tierSettings('high', true, 1).maxDpr).toBe(1); // nunca más DPR que el del equipo
  expect(pickTier(16.7)).toBe('high'); expect(pickTier(22)).toBe('medium'); expect(pickTier(40)).toBe('low');
  expect(pickTier(40, 'high')).toBe('high'); expect(pickTier(5, 'nada')).toBe('high');
  expect(lower('high')).toBe('medium'); expect(lower('low')).toBe('low');
});

for (const q of ['low', 'medium', 'high']) {
  test(`?quality=${q} fuerza el nivel`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'una vez alcanza');
    await boot(page, `/?quality=${q}`);
    await page.touchscreen.tap(8, 400);
    const live = await page.waitForSelector('html.is-live', { timeout: 30_000 }).then(() => true, () => false);
    test.skip(!live, 'sin WebGL');
    await expect.poll(() => page.evaluate(() => (window as any).__debug?.quality)).toBe(q);
    expect(await page.evaluate(() => (window as any).__debug?.baked), 'las texturas se generaron en el worker').toBe(true);
  });
}
