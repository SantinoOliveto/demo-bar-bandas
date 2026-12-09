// Imagen para compartir el link (Open Graph / Twitter Card): 1200×630, el escenario renderizado, el logo y una línea.
// Se arma como HTML con las fuentes del sitio y se captura con Playwright (un navegador, headless), después sharp la
// pasa a JPG liviano. Uso: node scripts/og.mjs  → public/og.jpg
import { chromium } from 'playwright';
import sharp from 'sharp';
import { writeFile, mkdtemp } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root = process.cwd();
const f = (p) => pathToFileURL(path.join(root, p)).href;
const LINE = 'Bandas en vivo · Carlos Casares 970, Castelar';
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Geist; src: url(${f('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')}); font-weight: 100 900; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #070504; }
.bg { position: absolute; inset: 0; background: url(${f('public/renders/stage-wide-1920.webp')}) 62% 46% / 1400px auto no-repeat; }
/* velo a la izquierda para el logo y abajo para la línea; la escena queda viva a la derecha */
.veil { position: absolute; inset: 0; background:
  linear-gradient(90deg, rgb(7 5 4 / .94) 0%, rgb(7 5 4 / .78) 34%, rgb(7 5 4 / .2) 62%, rgb(7 5 4 / 0) 80%),
  linear-gradient(0deg, rgb(7 5 4 / .7), rgb(7 5 4 / 0) 34%); }
.card { position: absolute; left: 84px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 34px; }
.logo { width: 420px; height: auto; }
.rule { position: relative; width: 360px; height: 2px; margin-left: 8px;
  background: linear-gradient(90deg, rgb(243 163 60 / .9), rgb(243 163 60 / .5) 60%, rgb(243 163 60 / 0)); }
.rule::before { content: ''; position: absolute; left: -14px; top: -13px; width: 28px; height: 28px;
  background: radial-gradient(closest-side, #fff3dc 0 17%, #ffb44d 32%, rgb(255 160 60 / .3) 56%, rgb(255 160 60 / 0)); }
.line { margin: 0 0 0 8px; font: 560 30px/1.2 Geist, sans-serif; letter-spacing: -.01em; color: #f6efe6; }
</style>
<div class="bg"></div><div class="veil"></div>
<div class="card"><img class="logo" src="${f('public/logo.png')}" alt=""><span class="rule"></span><p class="line">${LINE}</p></div>`;

const dir = await mkdtemp(path.join(os.tmpdir(), 'og-'));
const file = path.join(dir, 'og.html');
await writeFile(file, html);
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ type: 'png' });
  const jpg = await sharp(png).jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
  await writeFile(process.argv[2] ?? 'public/og.jpg', jpg);
  console.log('og.jpg', Math.round(jpg.length / 1024), 'KB');
} finally { await browser.close(); }
