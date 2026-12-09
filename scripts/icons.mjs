// Favicon e íconos de la app a partir del logo (public/logo.png). Favicon: el logo entero sin fondo.
// Íconos de la app (iOS, manifest): la "W" de "Whiskey" sobre el negro cálido de la web, con la línea ámbar debajo.
// El logo es raster (sin vector), así que no hay favicon SVG: .ico (16/32/48) + PNG.
// Uso: node scripts/icons.mjs  → public/favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png, icon-mask-512.png
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';

const BG = '#0f0b08', AMBER = '#f3a33c';
const W = await (async () => {
  const crop = await sharp('public/logo.png').extract({ left: 68, top: 162, width: 222, height: 266 }).toBuffer();
  // fundido a la derecha: corta el arranque de la "h", que en el logo se cruza con la W
  const fade = Buffer.from(`<svg width="222" height="266"><defs><linearGradient id="g"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="222" height="266" fill="url(#g)"/></svg>`);
  return sharp(crop).composite([{ input: fade, blend: 'dest-in' }]).png().toBuffer();
})();

/** ícono cuadrado; pad = margen relativo (los maskable necesitan zona segura de 10 %+), round = esquinas */
async function tile(size, { pad = 0.12, round = 0.22, line = size >= 32 } = {}) {
  const p = Math.round(size * pad), inner = size - p * 2;
  const lh = Math.max(1.5, size * 0.03);
  const bg = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * round}" fill="${BG}"/>${line
    ? `<defs><linearGradient id="l"><stop offset="0" stop-color="${AMBER}" stop-opacity="0"/><stop offset=".25" stop-color="${AMBER}"/><stop offset=".75" stop-color="${AMBER}"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></linearGradient></defs><rect x="${size * 0.18}" y="${size * 0.84}" width="${size * 0.64}" height="${lh}" fill="url(#l)"/>` : ''}</svg>`);
  const h = line ? Math.round(inner * 0.84) : inner;
  const mark = await sharp(W).resize({ width: inner, height: h, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return sharp(bg).composite([{ input: mark, top: line ? Math.round(p * 0.7) : p, left: p }]).png().toBuffer();
}

/** .ico con PNG adentro (lo aceptan todos los navegadores actuales) */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(size >= 256 ? 0 : size, e); head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.buf)]);
}

const out = process.argv[2] ?? 'public';
// favicon: el logo entero, sin fondo (transparente), recortado a lo que tiene tinta y centrado en el cuadrado
const logo = await sharp('public/logo.png').trim().toBuffer();
const small = await Promise.all([16, 32, 48].map(async (size) => ({ size, buf: await sharp(logo).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() })));
await writeFile(`${out}/favicon.ico`, ico(small));
await writeFile(`${out}/apple-touch-icon.png`, await tile(180, { round: 0 })); // iOS redondea solo
await writeFile(`${out}/icon-192.png`, await tile(192));
await writeFile(`${out}/icon-512.png`, await tile(512));
await writeFile(`${out}/icon-mask-512.png`, await tile(512, { pad: 0.2, round: 0 })); // maskable: zona segura
console.log('íconos listos en', out);
