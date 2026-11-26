// Genera todos los renders estáticos: levanta Vite, abre el estudio en Chrome (Playwright),
// baja el PNG de cada pieza y lo pasa a WebP en varios tamaños con sharp.
// Uso: npm run renders            (todo)
//      npm run renders -- beer mic (solo esas piezas)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'renders');
const raw = path.join(root, 'renders-raw'); // PNG sin comprimir (ignorado por git)

// id → tamaño de render (se renderiza al doble y se reduce: supersampling)
const JOBS = {
  guitar: [1400, 1400], 'guitar-body': [1400, 1400], mic: [1400, 1400], amp: [1400, 1400], cymbal: [1400, 1400],
  drums: [1400, 1400], cable: [1400, 1400],
  beer: [1400, 1400], burger: [1400, 1400], oldfashioned: [1400, 1400], fernet: [1400, 1400], picada: [1400, 1400],
  'stage-wide': [1920, 1080], 'stage-wide@m': [960, 1700],
  'stage-gCymbal': [1400, 1050], 'stage-gSign': [1400, 1050], 'stage-gPedals': [1400, 1050],
  'stage-gHead': [1050, 1400], 'stage-gMixer': [1400, 1050], 'stage-gKnobs': [1400, 1050], 'stage-drums': [1400, 1050], 'stage-mic': [1050, 1400],
};
const WIDTHS = [480, 960, 1400, 1920];

const only = process.argv.slice(2);
const ids = Object.keys(JOBS).filter((k) => !only.length || only.includes(k));

await mkdir(out, { recursive: true });
await mkdir(raw, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } });
await server.listen();
const browser = await chromium.launch({
  channel: process.env.RENDER_CHANNEL ?? 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('  page error:', e.message));

for (const id of ids) {
  const [w, h] = JOBS[id];
  const pageId = id.replace('@m', '');
  const t0 = Date.now();
  await page.goto(`http://localhost:5199/scripts/render.html?id=${pageId}&w=${w * 2}&h=${h * 2}`);
  await page.waitForFunction(() => window.__png || window.__err, null, { timeout: 240_000 });
  const err = await page.evaluate(() => window.__err);
  if (err) { console.error(`✗ ${id}: ${err}`); continue; }
  const png = Buffer.from((await page.evaluate(() => window.__png)).split(',')[1], 'base64');
  const name = id.replace('@m', '-m');
  await writeFile(path.join(raw, `${name}.png`), png);
  for (const tw of WIDTHS.filter((x) => x <= w)) {
    await sharp(png).resize({ width: tw }).webp({ quality: 80, effort: 6 }).toFile(path.join(out, `${name}-${tw}.webp`));
  }
  console.log(`✓ ${id} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

await browser.close();
await server.close();
