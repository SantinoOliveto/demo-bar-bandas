// Verificación visual: captura cada paso (y un frame en medio de cada transición) en varios tamaños,
// y chequea overflow horizontal, header pisando contenido y errores de consola.
// Uso: npm run dev (en otra terminal) → node scripts/shots.mjs [carpeta-salida] [filtro-de-tamaño]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = process.argv[2] ?? 'shots';
const only = process.argv[3];
const URL = process.env.URL ?? 'http://localhost:5173/';
const VIEWPORTS = [
  { name: '360x740', width: 360, height: 740, mobile: true },
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '430x932', width: 430, height: 932, mobile: true },
  { name: '768x1024', width: 768, height: 1024, mobile: true },
  { name: '1024x768', width: 1024, height: 768, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
].filter((v) => !only || v.name === only);

const browser = await chromium.launch({
  channel: process.env.RENDER_CHANNEL ?? 'chrome', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const report = [];
for (const vp of VIEWPORTS) {
  const dir = path.join(OUT, vp.name);
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.mobile ? 2 : 1, isMobile: vp.mobile, hasTouch: vp.mobile,
    userAgent: vp.mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' : undefined,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('html.is-loaded');
  await page.mouse.move(vp.width / 2, vp.height / 2); // arranca el 3D
  await page.waitForSelector('html.is-live', { timeout: 30000 }).catch(() => errors.push('3D no arrancó'));
  await page.waitForTimeout(1500);
  const ids = await page.$$eval('[data-step]', (els) => els.map((e) => e.id));
  for (let i = 0; i < ids.length; i++) {
    if (i > 0) {
      await page.evaluate((k) => window.__steps.go(k), i);
      await page.waitForTimeout(440); // en medio: el texto viejo ya salió y el nuevo no entró
      await page.screenshot({ path: path.join(dir, `${i}-${ids[i]}-mid.jpg`), quality: 70, scale: 'css' });
      await page.waitForTimeout(1300);
    }
    await page.screenshot({ path: path.join(dir, `${i}-${ids[i]}.jpg`), quality: 80, scale: 'css' });
    const check = await page.evaluate((id) => {
      const step = document.getElementById(id);
      const logo = document.querySelector('.nav__logo img').getBoundingClientRect();
      const tops = [...step.querySelectorAll('[data-in]:not([aria-hidden="true"])')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top);
      return {
        docOverflowX: document.documentElement.scrollWidth - innerWidth,
        stepOverflowX: step.scrollWidth - step.clientWidth,
        stepOverflowY: step.scrollHeight - step.clientHeight,
        navOverlap: Math.max(0, logo.bottom - Math.min(...tops)),
      };
    }, ids[i]);
    report.push({ vp: vp.name, step: ids[i], ...check });
  }
  if (errors.length) report.push({ vp: vp.name, errors });
  await ctx.close();
}
await browser.close();
const bad = report.filter((r) => r.errors || r.docOverflowX > 0 || r.stepOverflowX > 0 || r.stepOverflowY > 0 || r.navOverlap > 0);
console.log(bad.length ? JSON.stringify(bad, null, 1) : 'sin problemas');
