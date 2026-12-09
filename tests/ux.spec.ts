// Links, teclado y movimiento reducido.
import { test, expect } from '@playwright/test';
import { boot, goStep, STEPS } from './helpers';

test('todos los links apuntan a donde corresponde', async ({ page }) => {
  await boot(page);
  await goStep(page, 'agenda'); // la agenda arma sus links al cargar
  const links = await page.$$eval('a[href]', (as) => as.map((a) => ({ href: a.getAttribute('href')!, abs: (a as HTMLAnchorElement).href, text: a.textContent!.trim().slice(0, 30), target: a.target, rel: a.rel })));
  const ids = new Set(await page.$$eval('[id]', (e) => e.map((x) => x.id)));
  for (const l of links) {
    expect(l.href, `"${l.text}" sin destino`).not.toBe('#');
    // #show=<id>: link directo a la ficha de una noche de la agenda (lo abre src/agenda/ui.ts)
    if (l.href.startsWith('#show=')) continue;
    if (l.href.startsWith('#')) { expect(ids.has(l.href.slice(1)), `ancla rota ${l.href}`).toBe(true); continue; }
    const u = new URL(l.abs);
    expect(['https:', 'http:'].includes(u.protocol) || u.origin === new URL(page.url()).origin, `${l.href}`).toBe(true);
    if (u.origin !== new URL(page.url()).origin) {
      expect(l.target, `"${l.text}" externo: abre en otra pestaña`).toBe('_blank');
      expect(l.rel, `"${l.text}" externo: rel=noopener`).toContain('noopener');
    }
    if (u.hostname === 'wa.me') {
      expect(u.pathname, 'número de WhatsApp').toMatch(/^\/\d{10,15}$/);
      expect(u.searchParams.get('text')?.length ?? 0, `"${l.text}": mensaje prellenado`).toBeGreaterThan(10);
    }
  }
  const maps = links.find((l) => /maps|goo\.gl/.test(l.abs));
  expect(maps, 'link a Maps').toBeTruthy();
});

test('teclado: el foco siempre se ve y Tab no sale del paso activo', async ({ page }, info) => {
  test.skip(!!info.project.use.hasTouch, 'teclado físico: desktop');
  await boot(page);
  for (const id of ['agenda', 'carta', 'reservar', 'datos'] as const) {
    await goStep(page, id);
    for (let k = 0; k < 6; k++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        // fin del documento: el navegador pasa el foco a su propia barra (en headless queda en <body>)
        if (e === document.body) return { inStep: true, outline: true, tag: 'BODY' };
        const cs = getComputedStyle(e);
        return { inStep: !!e.closest('[data-step].is-active, .nav, .dots, .skip'), outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0, tag: e.tagName + '.' + e.className };
      });
      expect(f.inStep, `${id}: el foco se fue a un paso oculto (${f.tag})`).toBe(true);
      expect(f.outline, `${id}: foco invisible en ${f.tag}`).toBe(true);
    }
  }
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sin 3D ni cámara: los pasos cambian con un fundido', async ({ page }, info) => {
    await boot(page);
    if (info.project.use.hasTouch) await page.touchscreen.tap(10, 300); else await page.mouse.move(10, 300);
    await page.waitForTimeout(1500);
    expect(await page.locator('html').getAttribute('class')).not.toContain('is-live');
    await page.evaluate(() => (window as any).__steps.go(2));
    // el póster de cada paso se cruza con fundido; los textos no se desplazan
    await page.waitForTimeout(120);
    const y = await page.$eval('#agenda [data-in]', (e) => getComputedStyle(e).transform);
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(y);
    await expect(page.locator('#agenda')).toBeVisible();
  });

  test('touch: el pozo de luz del paso final ya está puesto al llegar', async ({ page }, info) => {
    test.skip(!info.project.use.hasTouch, 'solo touch');
    await boot(page);
    await goStep(page, 'reservar');
    await expect(page.locator('#reservar')).toHaveClass(/is-lit/);
    const op = await page.$eval('#reservar .cta__ctas', (e) => getComputedStyle(e, '::before').opacity);
    expect(op).toBe('1');
  });
});

test('ningún paso queda trabado ni a medias después de navegar rápido', async ({ page }) => {
  await boot(page);
  for (const i of [3, 7, 1, 9, 0, 5]) { await page.evaluate((k) => (window as any).__steps.go(k), i); await page.waitForTimeout(150); }
  await page.waitForTimeout(1500);
  const state = await page.evaluate(() => {
    const steps = [...document.querySelectorAll<HTMLElement>('[data-step]')];
    return { active: steps.filter((s) => s.classList.contains('is-active') && getComputedStyle(s).visibility !== 'hidden' && +getComputedStyle(s).opacity > 0.99).map((s) => s.id), at: document.documentElement.dataset.at, idx: (window as any).__steps.index };
  });
  expect(state.active, 'exactamente un paso visible').toEqual([STEPS[state.idx]]);
  expect(state.at).toBe(STEPS[state.idx]);
});
