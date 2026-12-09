// Mide la entrada en un build de producción: node scripts/perf.mjs [url] [runs]
// (antes: npm run build && npx vite preview --port 4180). Mobile = Pixel 7 con red 4G lenta simulada y CPU 4x;
// desktop = 1440×900 sin limitar. WebGL con GPU real (ANGLE/D3D11 en Windows), igual que la suite de Playwright.
import { chromium, devices } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:4180/';
const runs = +(process.argv[3] ?? 2);
const gpu = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
// "Slow 4G" de Lighthouse: 150 ms de RTT, 1,6 Mbps de bajada, 750 kbps de subida
const NET = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };

const PROFILES = {
  mobile: { ctx: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }, throttle: true },
  desktop: { ctx: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, throttle: false },
};

// corre antes que cualquier script de la página: anota cuándo aparece cada clase de estado en <html>
const PROBE = () => {
  const p = (window.__perf = { lt: 0 });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) p.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) p.lt += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) p.cls = (p.cls ?? 0) + e.value; }).observe({ type: 'layout-shift', buffered: true });
  const seen = (c) => { const t = performance.now(); for (const k of ['is-loaded', 'is-live']) if (c.contains(k) && !p[k]) p[k] = t; };
  // al correr este script todavía no existe <html>: se observa el documento entero
  new MutationObserver(() => document.documentElement && seen(document.documentElement.classList)).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
};

const kind = (u) => /\.js(\?|$)/.test(u) ? 'js' : /\.css/.test(u) ? 'css' : /\.woff2?/.test(u) ? 'font' : /\.(webp|avif|png|jpe?g|svg|ico)/.test(u) ? 'img' : 'other';

async function once(name, repeat) {
  const { ctx, throttle } = PROFILES[name];
  const browser = await chromium.launch({ args: gpu });
  // segunda visita: misma sesión (caché HTTP y service worker), se mide la recarga
  const context = await browser.newContext({ ...ctx, serviceWorkers: repeat ? 'allow' : 'block' });
  let page = await context.newPage();
  if (repeat) {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('html.is-live', { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(+(process.env.SETTLE ?? 3000)); // el SW y el Worker terminan de guardar
    // RELOAD=1: recarga en la misma pestaña; si no, pestaña nueva (GAP=ms: espera entre cerrar y abrir)
    if (!process.env.RELOAD) { await page.close(); if (process.env.GAP) await new Promise((r) => setTimeout(r, +process.env.GAP)); page = await context.newPage(); }
  }
  const cdp = await context.newCDPSession(page);
  if (throttle) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', NET);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  // bytes reales por la red (transferSize de Resource Timing da 0 en recursos de otros orígenes y en workers)
  const bytes = {};
  const sizes = new Map();
  cdp.on('Network.responseReceived', (e) => sizes.set(e.requestId, e.response.url));
  cdp.on('Network.loadingFinished', (e) => { const u = sizes.get(e.requestId); if (u) { const k = kind(u); bytes[k] = (bytes[k] ?? 0) + e.encodedDataLength; } });
  if (!throttle) await cdp.send('Network.enable');
  await page.addInitScript(PROBE);
  if (repeat && process.env.RELOAD) await page.reload({ waitUntil: 'load' }); else await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__perf['is-live'] || performance.now() > 30000, null, { timeout: 40000, polling: 200 }).catch(() => {});
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const p = window.__perf;
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    const marks = Object.fromEntries(performance.getEntriesByType('mark').filter((m) => m.name.startsWith('hero:')).map((m) => [m.name.slice(5), Math.round(m.startTime)]));
    const res = performance.getEntriesByType('resource').map((e) => ({ u: e.name.split('/').pop().split('?')[0], end: Math.round(e.responseEnd) }));
    return { fcp, lcp: p.lcp, usable: p['is-loaded'], live: p['is-live'], cls: p.cls ?? 0, longTasks: Math.round(p.lt), dcl: nav.domContentLoadedEventEnd, marks, res };
  });
  await browser.close();
  return { ...r, kb: Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)])) };
}

const ms = (v) => (v == null ? '—' : `${(v / 1000).toFixed(2)} s`);
const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const repeat = process.argv.includes('--repeat');
for (const name of process.argv[4] && !process.argv[4].startsWith('--') ? [process.argv[4]] : Object.keys(PROFILES)) {
  const all = [];
  for (let i = 0; i < runs; i++) all.push(await once(name, repeat));
  const m = (k) => med(all.map((r) => r[k]));
  console.log(`\n## ${name} (${runs} corridas, mediana)`);
  console.log(`FCP ${ms(m('fcp'))} · LCP ${ms(m('lcp'))} · usable ${ms(m('usable'))} · 3D en vivo ${ms(m('live'))} · CLS ${m('cls').toFixed(3)} · long tasks ${m('longTasks')} ms`);
  const last = all[all.length - 1];
  console.log('KB por la red (comprimido):', JSON.stringify(last.kb));
  console.log('hero (ms desde navegación):', JSON.stringify(last.marks));
  // cuánto tardó cada etapa del armado (mediana entre corridas)
  const ks = Object.keys(last.marks);
  console.log('etapas (ms):', ks.slice(1).map((k, i) => `${k} ${med(all.map((r) => r.marks[k] - r.marks[ks[i]]))}`).join(' · '));
  const slow = last.res.sort((a, b) => b.end - a.end).slice(0, 8).map((r) => `${r.u} ${ms(r.end)}`);
  console.log('últimos recursos en llegar:', slow.join(' · '));
}
