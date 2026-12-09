// Texturas procedurales (canvas). Todo se genera en runtime: no hay imágenes externas.
import * as THREE from 'three';

let seed = 1337;
export const setSeed = (s: number) => (seed = s);
export const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a: number, b: number) => a + rand() * (b - a);

// Value noise con tabla de permutación fija (determinista para que los renders sean reproducibles)
const perm = new Uint8Array(512);
const grad = new Float32Array(256);
{
  let s = 42;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 256; i++) { perm[i] = i; grad[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
}
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i: number, j: number) => grad[perm[(perm[(xi + i) & 255] + yi + j) & 255]];
  const a = h(0, 0) + (h(1, 0) - h(0, 0)) * u;
  const b = h(0, 1) + (h(1, 1) - h(0, 1)) * u;
  return a + (b - a) * v;
}
export function fbm(x: number, y: number, oct = 5) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

/** canvas 2D que funciona en la página y en un Web Worker (ahí no hay document: OffscreenCanvas, misma API 2D).
 *  shortcut: se tipa como HTMLCanvasElement porque los usos (getContext('2d'), width/height) son comunes a los dos */
export function canvas2d(w = 1, h = 1): HTMLCanvasElement {
  if (typeof document !== 'undefined') return Object.assign(document.createElement('canvas'), { width: w, height: h });
  return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement;
}

type Px = (u: number, v: number) => [number, number, number] | [number, number, number, number];

// ---- grabar y reproducir: generar los píxeles es lo que más tarda al arrancar (segundos en un teléfono) ----
// Un Web Worker (texBake.worker.ts) corre el mismo código con la grabación activa y devuelve los píxeles de cada
// textura en orden. La página después arma la escena reproduciéndolos: pxTex, drawTex y normalTex usan los
// píxeles grabados en vez de calcularlos. Es determinístico (mismo código, mismo orden de llamadas); si una
// textura no coincide en tamaño, se deja de reproducir y se calcula todo de nuevo (más lento, nunca incorrecto).
let rec: ImageData[] | null = null;
let rep: { list: ImageData[]; i: number } | null = null;
export const texRecord = () => { rec = []; };
export const texTake = () => { const l = rec ?? []; rec = null; return l; };
export const texReplay = (list: ImageData[] | null) => { rep = list ? { list, i: 0 } : null; };
// Worker de la escena (texBake.worker.ts): las texturas base las calculan otros Workers en paralelo; acá solo hace
// falta que existan los materiales (texturas de 1×1, sin calcular ni grabar nada)
let skip = false;
export const texSkip = (on: boolean) => { skip = on; };
const skipped = (srgb: boolean) => (skip ? finish(new THREE.CanvasTexture(canvas2d()), srgb) : null);
/** siguiente textura grabada si coincide en tamaño (si no, se corta la reproducción) */
const replayed = (w: number, h: number) => {
  if (!rep) return null;
  const d = rep.list[rep.i++];
  if (d && d.width === w && d.height === h) return d;
  if (import.meta.env.DEV) console.warn('[tex] la reproducción no coincide: se calcula todo', rep.i - 1, w, h);
  rep = null; return null;
};

/** textura armada con los píxeles grabados, o null si no hay reproducción (o no coincide) */
function fromReplay(w: number, h: number, srgb: boolean) {
  const got = replayed(w, h);
  if (!got) return null;
  const c = canvas2d(w, h);
  c.getContext('2d')!.putImageData(got, 0, 0);
  return finish(new THREE.CanvasTexture(c), srgb);
}

/** Textura por píxel. fn recibe u,v en 0..1 y devuelve rgb(a) 0..255 */
export function pxTex(w: number, h: number, fn: Px, srgb = true) {
  const r = skipped(srgb) ?? fromReplay(w, h, srgb); if (r) return r;
  const c = canvas2d();
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = fn(x / w, y / h);
    const i = (y * w + x) * 4;
    d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p.length > 3 ? (p as number[])[3] : 255;
  }
  ctx.putImageData(img, 0, 0);
  rec?.push(img);
  return finish(new THREE.CanvasTexture(c), srgb);
}

/** Textura dibujada con la API 2D */
export function drawTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const r = skipped(srgb) ?? fromReplay(w, h, srgb); if (r) return r;
  const c = canvas2d();
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h); rec?.push(ctx.getImageData(0, 0, w, h));
  return finish(new THREE.CanvasTexture(c), srgb);
}

/** Normal map a partir de una función de altura 0..1 */
export function normalTex(w: number, h: number, height: (u: number, v: number) => number, strength = 2) {
  const r = skipped(false) ?? fromReplay(w, h, false); if (r) return r; // reproducido: ni siquiera se calcula la altura
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x / w, y / h);
  const at = (x: number, y: number) => H[((y + h) % h) * w + ((x + w) % w)];
  return pxTex(w, h, (u, v) => {
    const x = Math.floor(u * w), y = Math.floor(v * h);
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [(-dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  }, false);
}

function finish(t: THREE.Texture, srgb: boolean) {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i] - x) * t) as [number, number, number];
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (e0: number, e1: number, x: number) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
