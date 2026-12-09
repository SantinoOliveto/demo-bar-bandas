// Volver al hero (el plano general, el más pesado) desde otros pasos, varias veces seguidas, con la CPU 4x más lenta
// desde la carga (como un teléfono de gama media: el nivel de calidad se calibra con esa CPU), en el build de
// producción. Ningún frame de la vuelta puede pasarse del presupuesto ni el canvas redimensionarse (cada cambio de
// DPR era un tirón de cientos de ms).
import { test, expect } from '@playwright/test';

/** 60 Hz: 16,7 ms por frame. Más de 50 ms (dos frames perdidos seguidos) ya se ve como un trabón; un frame suelto de
 *  33 ms es ruido de la emulación de CPU y se tolera, pero no más del 5 % */
const BUDGET = 50;
const LAPS = [1, 3, 5, 7, 2, 4, 6, 8];

test('vuelta al hero: sin frames fuera de presupuesto con CPU 4x', async ({ page, browserName }, info) => {
  test.skip(info.project.name !== 'mobile' || browserName !== 'chromium', 'CPU limitada por CDP: Chromium, una vez');
  test.setTimeout(120_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto('http://localhost:4180/', { waitUntil: 'load' });
  const live = await page.waitForSelector('html.is-live', { timeout: 60_000 }).then(() => true, () => false);
  test.skip(!live, 'sin WebGL2: queda la imagen');
  await page.waitForTimeout(2500); // termina la entrada (haz y texto)
  const size = () => page.$eval('.stage__canvas', (c: HTMLCanvasElement) => `${c.width}x${c.height}`);
  const size0 = await size();
  const go = (i: number) => page.evaluate((i) => (document.querySelector(`[data-dot="${i}"]`) as HTMLElement).click(), i);
  const back: number[][] = [];
  for (const to of LAPS) {
    await go(to);
    await page.waitForTimeout(1700);
    // frames desde el click de vuelta hasta que terminó el cambio de paso (~1 s) y un poco más
    back.push(await page.evaluate(() => new Promise<number[]>((done) => {
      const out: number[] = []; const t0 = performance.now(); let last = t0;
      const f = (t: number) => { out.push(t - last); last = t; if (t - t0 < 1400) requestAnimationFrame(f); else done(out); };
      (document.querySelector('[data-dot="0"]') as HTMLElement).click();
      requestAnimationFrame(f);
    })));
    await page.waitForTimeout(600);
  }
  const all = back.flat().slice().sort((a, b) => a - b);
  const p95 = all[Math.floor(all.length * 0.95)];
  const worst = back.map((fs) => Math.max(...fs).toFixed(0));
  console.log(`vuelta al hero ×${LAPS.length}: ${all.length} frames, mediana ${all[all.length >> 1].toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, peor por vuelta ${worst.join('/')} ms`);
  expect(Math.max(...all), `ningún frame > ${BUDGET} ms (peor por vuelta: ${worst.join('/')})`).toBeLessThanOrEqual(BUDGET);
  expect(p95, 'casi todo a 60 fps: p95 dentro de 2 frames').toBeLessThanOrEqual(34);
  expect(await size(), 'el canvas no se redimensionó (sin saltos de DPR)').toBe(size0);
});
