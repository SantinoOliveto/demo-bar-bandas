// Salud de cada paso: sin errores ni warnings en consola, sin requests fallidos, sin overflow horizontal,
// nada cortado contra los bordes y el header sin pisar el contenido. Más axe-core (WCAG 2.1 AA) en cada paso.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { boot, goStep, start3D, STEPS } from './helpers';

test('cada paso: layout sano y consola limpia', async ({ page }, info) => {
  const issues = await boot(page);
  await start3D(page, !!info.project.use.hasTouch);
  for (const id of STEPS) {
    await goStep(page, id);
    const r = await page.evaluate((id) => {
      const step = document.getElementById(id)!;
      const vw = innerWidth;
      // textos y controles visibles del paso (los carruseles recortan a propósito: se excluyen sus pistas)
      const els = [...step.querySelectorAll<HTMLElement>('h1, h2, h3, p, li, .btn, dt, dd, figcaption')]
        .filter((e) => e.offsetParent && !e.closest('[data-car-track], [aria-hidden="true"], .scroll, [data-scroll]'))
        // dentro de una fila con scroll horizontal (chips, pestañas) quedar recortado es lo esperado
        .filter((e) => { for (let a = e.parentElement; a && a !== step; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return false; return true; });
      const cut = els.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.left < -1 || b.right > vw + 1); }).map((e) => e.outerHTML.slice(0, 80));
      const nav = document.querySelector('.nav')!.getBoundingClientRect();
      const firstIn = [...step.querySelectorAll<HTMLElement>('[data-in]:not([aria-hidden="true"])')].map((e) => e.getBoundingClientRect()).filter((b) => b.height > 0);
      const canvas = document.querySelector('.stage')!.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth - vw,
        cut,
        navOverlap: firstIn.length ? Math.max(0, nav.bottom - Math.min(...firstIn.map((b) => b.top))) : 0,
        stageCovers: canvas.left <= 0 && canvas.top <= 0 && canvas.right >= vw && canvas.bottom >= innerHeight,
      };
    }, id);
    expect(r.overflowX, `${id}: overflow horizontal`).toBeLessThanOrEqual(0);
    expect(r.cut, `${id}: elementos cortados contra el borde`).toEqual([]);
    expect(r.navOverlap, `${id}: el header pisa el contenido`).toBeLessThanOrEqual(1);
    expect(r.stageCovers, `${id}: el fondo no cubre el viewport`).toBe(true);
  }
  expect(issues, 'consola y red').toEqual([]);
});

for (const id of STEPS) {
  test(`axe: ${id}`, async ({ page }) => {
    await boot(page);
    await goStep(page, id);
    const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const v = res.violations.map((x) => `${x.id} (${x.impact}): ${x.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(v).toEqual([]);
  });
}
