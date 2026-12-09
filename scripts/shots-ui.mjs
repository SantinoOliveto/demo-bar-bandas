// Verificación de UI: botones en cada estado (forzados con DevTools), filtros de la agenda con el cambio de pestaña,
// ficha con links, footer con el haz sobre el logo y sobre una fila, y una secuencia de frames del haz yendo a un botón.
// Uso: npm run dev → node scripts/shots-ui.mjs [carpeta]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const OUT = process.argv[2] ?? 'shots-ui';
const URL = process.env.URL ?? 'http://localhost:5173/';
const VPS = [
  { name: '390x844', width: 390, height: 844, mobile: true },
  { name: '430x932', width: 430, height: 932, mobile: true },
  { name: '768x1024', width: 768, height: 1024, mobile: true },
  { name: '1440x900', width: 1440, height: 900, mobile: false },
];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const problems = [];
for (const vp of VPS) {
  const dir = path.join(OUT, vp.name);
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, isMobile: vp.mobile, hasTouch: vp.mobile });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && problems.push(`${vp.name}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`${vp.name}: ${e.message}`));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('html.is-loaded');
  await page.mouse.move(10, 10);
  await page.waitForSelector('html.is-live', { timeout: 30000 });
  await page.waitForTimeout(1200);
  const shot = (n) => page.screenshot({ path: path.join(dir, `${n}.jpg`), quality: 85 });
  const go = async (i, wait = 1500) => { await page.evaluate((k) => window.__steps.go(k), i); await page.waitForTimeout(wait); };
  const idx = async (id) => page.evaluate((x) => [...document.querySelectorAll('[data-step]')].findIndex((s) => s.id === x), id);

  // paso final de reserva: reposo (en touch el haz se posa solo sobre "Reservar mesa") y secuencia del haz yendo al botón
  await go(await idx('reservar'), 2200);
  await shot('reservar-reposo');
  if (!vp.mobile) {
    const b = await page.$('#reservar .cta__ctas .btn:not(.btn--sec)');
    const r = await b.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    for (let f = 0; f < 8; f++) { await page.screenshot({ path: path.join(dir, `beam-${f}.jpg`), quality: 70 }); await page.waitForTimeout(60); }
    await page.waitForTimeout(300); await shot('reservar-hover');
    await page.mouse.move(5, vp.height - 5); await page.waitForTimeout(700);
  }
  // filtros: estado inicial, a mitad del deslizamiento y final
  await go(await idx('agenda'));
  await shot('filtros-1');
  await page.click('[data-type="stand-up"]');
  await page.waitForTimeout(180); await shot('filtros-2-mitad');
  await page.waitForTimeout(600); await shot('filtros-3');
  await page.click('[data-type="musica-en-vivo"]'); await page.waitForTimeout(700); await shot('filtros-4-musica');
  await page.click('[data-type="todo"]'); await page.waitForTimeout(500);
  // ficha con links
  await page.evaluate(() => { location.hash = '#show=festival-oeste-pesado'; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const p = document.querySelector('.sheet__panel'); const l = p.querySelector('.night__links'); p.scrollTop = l.offsetTop - 260; });
  await page.waitForTimeout(400); await shot('ficha-links');
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  // cierre y footer: haz sobre el logo, después sobre una fila
  await go(await idx('reservar')); await shot('cierre');
  await go(await idx('datos'), 2200); await shot('footer-logo');
  const row = await page.$('.footer__social .btn');
  if (vp.mobile) await row.tap(); else await row.hover();
  await page.waitForTimeout(500); await shot('footer-fila');
  await page.mouse.move(5, 5); await page.waitForTimeout(300);
  // estados de los botones: cada fila un estado
  await page.evaluate(() => {
    const ico = (n) => document.querySelector(`.footer__social .ico`).outerHTML;
    const arr = document.querySelector('#reservar .btn__arr').outerHTML;
    const row = (st) => `<div class="lab-row" data-st="${st}"><b>${st}</b>
      <button class="btn">Reservar mesa${arr}</button>
      <button class="btn btn--sec">Consultar por un cumple${arr}</button>
      <button class="btn btn--sec btn--sm">Reservar</button>
      <a class="btn btn--link" href="#">${ico()}<span>Instagram</span></a>
      <button class="btn btn--ico" aria-label="x"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
      <span style="display:flex;gap:14px"><button class="btn btn--tab" aria-pressed="false"><i class="mk mk--musica-en-vivo"></i>Música</button><button class="btn btn--tab" aria-pressed="true"><i class="mk mk--stand-up"></i>Stand-up</button></span></div>`;
    const lab = document.createElement('div');
    lab.id = 'lab';
    lab.innerHTML = ['reposo', 'hover', 'focus-visible', 'active'].map(row).join('');
    Object.assign(lab.style, { position: 'fixed', inset: '0', zIndex: 95, background: '#0d0907', padding: '20px', overflow: 'auto', display: 'grid', gap: '16px', alignContent: 'start' });
    document.body.append(lab);
    const css = document.createElement('style');
    css.textContent = '.lab-row{display:flex;flex-wrap:wrap;gap:16px 26px;align-items:center;padding-bottom:14px;border-bottom:1px solid #2a1f17}.lab-row b{width:100%;font:600 12px/1 sans-serif;color:#b3a593;letter-spacing:.1em;text-transform:uppercase}';
    document.head.append(css);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  for (const st of ['hover', 'focus-visible', 'active']) {
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: `[data-st="${st}"] .btn` });
    for (const nodeId of nodeIds) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: st === 'focus-visible' ? ['focus', 'focus-visible'] : [st] });
  }
  await page.waitForTimeout(1200);
  await shot('botones');
  const ov = await page.evaluate(() => { document.getElementById('lab').remove(); return document.documentElement.scrollWidth - innerWidth; });
  if (ov > 0) problems.push(`${vp.name}: overflow horizontal ${ov}px`);
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join('\n') : 'sin problemas');
