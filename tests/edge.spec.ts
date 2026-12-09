// Borde inferior y tiempos de la luz en los dos pasos con enfoque automático (el paso final de reserva).
// - La escena (.stage) y los pasos tienen que medir exactamente lo mismo, con la barra de URL visible u oculta
//   (se simula cambiando el alto del viewport, que es lo que hace el navegador al mostrarla u ocultarla).
// - Ningún paso queda con transform en reposo (si no, su velo fixed se recorta al borde del paso).
// - La luz arranca con el gesto y al 50 % de la transición ya está cerca del botón, siempre dentro de cuadro.
import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { boot, goStep, start3D, ndcOf, STEPS, type StepId } from './helpers';

const sharp = createRequire(import.meta.url)('sharp');
const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** brillo medio de una franja horizontal de la captura */
async function band(png: Buffer, y0: number, y1: number) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let s = 0, n = 0;
  for (let y = Math.max(0, y0); y < Math.min(info.height, y1); y++) for (let x = 0; x < info.width; x += 2) { const o = (y * info.width + x) * info.channels; s += lum(data[o], data[o + 1], data[o + 2]); n++; }
  return s / n;
}

const boxes = (page: Page, id: string) => page.evaluate((id) => {
  const r = (e: Element) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.right)].join(','); };
  const s = document.getElementById(id)!;
  return { stage: r(document.querySelector('.stage')!), steps: r(document.querySelector('.steps')!), step: r(s), vp: [0, innerHeight, 0, innerWidth].join(','), transform: getComputedStyle(s).transform };
}, id);

test.describe('touch', () => {
  test.skip(({ hasTouch }) => !hasTouch, 'mobile y tablet');

  for (const id of ['reservar'] as StepId[]) {
    test(`${id}: sin franja abajo, con la barra de URL visible u oculta`, async ({ page }) => {
      await boot(page);
      await start3D(page, true);
      await goStep(page, id);
      await page.waitForTimeout(500);
      const vp = page.viewportSize()!;
      for (const h of [vp.height, vp.height + 56, vp.height]) { // barra visible → oculta → visible
        await page.setViewportSize({ width: vp.width, height: h });
        await page.waitForTimeout(400);
        const b = await boxes(page, id);
        expect(b.transform, 'el paso no puede quedar con transform en reposo').toBe('none');
        expect(b.stage, 'la escena cubre el viewport').toBe(b.vp);
        expect(b.steps, 'los pasos miden lo mismo que la escena').toBe(b.stage);
        expect(b.step).toBe(b.stage);
        // la franja de abajo no puede ser más clara que la de arriba (el velo llega hasta el borde)
        const png = await page.screenshot();
        const bottom = await band(png, h - 40, h), above = await band(png, h - 120, h - 40);
        // (el pozo de los botones aclara un poco la zona a propósito; una franja sin velo da 2 o 3 veces más)
        expect(bottom, `franja clara abajo (${bottom.toFixed(1)} contra ${above.toFixed(1)})`).toBeLessThanOrEqual(above * 1.35 + 2);
      }
    });
  }

  test('ningún paso queda con transform en reposo', async ({ page }) => {
    await boot(page);
    for (const id of STEPS) {
      await goStep(page, id);
      expect((await boxes(page, id)).transform, id).toBe('none');
    }
  });

  for (const [from, to, sel] of [
    ['opiniones', 'reservar', '#reservar .cta__ctas .btn:not(.btn--sec)'],
    ['faq', 'reservar', '#reservar .cta__ctas .btn:not(.btn--sec)'], ['datos', 'reservar', '#reservar .cta__ctas .btn:not(.btn--sec)'],
  ] as [StepId, StepId, string][]) {
    test(`luz ${from} → ${to}: arranca con el gesto, llega rápido y no sale de cuadro`, async ({ page }) => {
      await boot(page);
      test.skip(!(await start3D(page, true)), 'sin WebGL');
      await goStep(page, from);
      const idx = STEPS.indexOf(to);
      // muestras del estado de la luz cada frame durante la transición, con el tiempo desde el gesto
      const samples = await page.evaluate((idx) => new Promise<{ t: number; k: number; x: number; y: number; on: boolean; blend: number }[]>((done) => {
        const out: { t: number; k: number; x: number; y: number; on: boolean; blend: number }[] = [];
        const t0 = performance.now();
        (window as any).__steps.go(idx);
        const f = () => {
          const d = (window as any).__debug ?? {}, L = d.lightTargetDest ?? {};
          out.push({ t: performance.now() - t0, k: L.k ?? 0, x: L.x ?? 9, y: L.y ?? 9, on: !!d.focus?.slow, blend: d.blend ?? 0 });
          if (performance.now() - t0 < 1100) requestAnimationFrame(f); else done(out);
        };
        requestAnimationFrame(f);
      }), idx);
      const btn = await ndcOf(page, sel);
      // el enfoque se pide en el mismo gesto: ya está activo en el primer frame después del cambio
      expect(samples[0].on, 'el enfoque arranca con el gesto, no al final de la transición').toBe(true);
      // cuando la cámara pasó la mitad de su viaje (blend ≥ 0,5; se mide por el progreso real y no por el reloj,
      // porque con varios navegadores con WebGL en paralelo los frames llegan espaciados) la luz ya llegó casi entera
      const mid = samples.filter((s) => s.blend >= 0.5).slice(0, 1); // si los frames saltean, el primero puede ser ya la llegada
      expect(mid.length, 'ningún frame a mitad de la transición').toBeGreaterThan(0);
      for (const s of mid) {
        expect(s.k, `a los ${Math.round(s.t)} ms`).toBeGreaterThan(0.9);
        expect(Math.hypot(s.x - btn.x, s.y - btn.y), `a los ${Math.round(s.t)} ms el haz apunta lejos del botón`).toBeLessThan(0.08);
      }
      // nunca apunta fuera de cuadro mientras está encendida
      for (const s of samples.filter((s) => s.k > 0.2)) expect(Math.max(Math.abs(s.x), Math.abs(s.y)), `fuera de cuadro a los ${Math.round(s.t)} ms`).toBeLessThan(1.05);
    });
  }
});
