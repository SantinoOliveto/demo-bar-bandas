// Imagen de entrada del hero = el frame 0 exacto del 3D (npm run hero-shot). Correrlo de nuevo si cambia la escena,
// la toma 'wide', las luces o los materiales. Levanta Vite, abre la página con ?heroshot (el 3D queda quieto en su
// frame 0: ver stage.hold en main.ts), saca el canvas solo y escribe:
//   public/renders/hero-p-*.avif|webp  vertical (relación < 0,9: teléfonos), nivel medio de mobile a DPR 1,5
//   public/renders/hero-l-*.avif|webp  horizontal 2,4:1 (desktop), nivel alto a DPR 1
//   src/hero-lqip.json                 versiones borrosas de ~20 px que van inline en el HTML (vite.config.ts)
// Por qué esas medidas: con FOV vertical fijo, cualquier pantalla de la misma orientación y más angosta que la
// imagen ve exactamente un recorte centrado de ella (object-fit: cover), así que la imagen calza con el 3D.
//
// node scripts/hero-shot.mjs --check  compara además la imagen contra el frame 0 en vivo (mobile y desktop)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium, devices } from 'playwright';
import sharp from 'sharp';

const OUT = 'public/renders';
const gpu = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
// todo lo que va encima del canvas (texto, velos, viñeta, grano) y la imagen: queda el canvas solo
const ONLY_CANVAS = '.loader, .steps, .nav, .dots, .grain, .skip, .stage__veil, .stage__blur { display: none !important; } .stage::after { content: none !important; }';
const ONLY_POSTER = `${ONLY_CANVAS} .stage__canvas { display: none !important; }`;
const SHOTS = {
  p: { ctx: { ...devices['Pixel 7'], viewport: { width: 760, height: 854 }, deviceScaleFactor: 1.5 }, widths: [480, 760, 1140] },
  l: { ctx: { viewport: { width: 2400, height: 1000 }, deviceScaleFactor: 1 }, widths: [1200, 1800, 2400] },
};

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const base = 'http://localhost:5199/';
const browser = await chromium.launch({ args: gpu });

/** captura de la página con solo el canvas (frame 0 del 3D) o solo la imagen (?no3d) */
async function grab(ctx, mode) {
  const context = await browser.newContext(ctx);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + (mode === '3d' ? '?heroshot' : '?no3d'));
  await page.addStyleTag({ content: mode === '3d' ? ONLY_CANVAS : ONLY_POSTER });
  if (mode === '3d') {
    const ok = await page.waitForSelector('html.is-live', { timeout: 60_000 }).then(() => true, () => false);
    if (!ok) throw new Error(`el 3D no arrancó (${errors.join(' | ') || 'sin WebGL2?'})`);
    await page.waitForTimeout(1600); // fundido de entrada del canvas (1,2 s)
  } else {
    await page.waitForFunction(() => [...document.querySelectorAll('.stage__hero img')].every((i) => i.complete && i.naturalWidth));
    await page.waitForTimeout(300);
  }
  const png = await page.screenshot({ type: 'png' });
  await context.close();
  return png;
}

if (!process.argv.includes('--check-only')) {
  const lq = {};
  for (const [k, { ctx, widths }] of Object.entries(SHOTS)) {
    const png = await grab(ctx, '3d');
    for (const w of widths) {
      const img = sharp(png).resize({ width: w });
      await img.clone().avif({ quality: 62, effort: 6, chromaSubsampling: '4:4:4' }).toFile(`${OUT}/hero-${k}-${w}.avif`);
      await img.clone().webp({ quality: 82, effort: 6 }).toFile(`${OUT}/hero-${k}-${w}.webp`);
    }
    const tiny = await sharp(png).resize({ width: k === 'p' ? 18 : 36 }).webp({ quality: 50 }).toBuffer();
    lq[k] = `data:image/webp;base64,${tiny.toString('base64')}`;
    console.log(`hero-${k}: ${widths.join(', ')} px (${(await sharp(png).metadata()).width} px de origen)`);
  }
  writeFileSync('src/hero-lqip.json', JSON.stringify(lq, null, 2) + '\n');
}

if (process.argv.includes('--check') || process.argv.includes('--check-only')) {
  // imagen (lo que se ve al cargar) contra el frame 0 en vivo, en las pantallas de prueba
  const CHECKS = {
    mobile: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  };
  mkdirSync('test-results', { recursive: true });
  for (const [name, ctx] of Object.entries(CHECKS)) {
    const [a, b] = [await grab(ctx, 'img'), await grab(ctx, '3d')];
    writeFileSync(`test-results/hero-${name}-imagen.png`, a);
    writeFileSync(`test-results/hero-${name}-3d.png`, b);
    const raw = async (x) => sharp(x).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const [ra, rb] = [await raw(a), await raw(b)];
    let sum = 0, over = 0;
    for (let i = 0; i < ra.data.length; i += 3) {
      const d = Math.max(Math.abs(ra.data[i] - rb.data[i]), Math.abs(ra.data[i + 1] - rb.data[i + 1]), Math.abs(ra.data[i + 2] - rb.data[i + 2]));
      sum += d; if (d > 16) over++;
    }
    const px = ra.data.length / 3;
    console.log(`${name}: diferencia media ${(sum / px).toFixed(2)}/255, píxeles con más de 16/255: ${((over / px) * 100).toFixed(2)} %`);
  }
}

await browser.close();
await server.close();
