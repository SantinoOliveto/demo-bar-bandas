// Recorrido de cámara por pasos. Sin three: lo usan el 3D, el velo y los pósters de respaldo.
// Cada paso es una parada (Key) en y = índice del paso. Si un paso trae varios planos, se reparten
// entre y e y + TOUR y la cámara los recorre mientras el paso está en pantalla.
import type { ShotKey } from '../models/stage';

export interface Look {
  shot: ShotKey;
  /** 0..1 cuánto se oscurece la escena detrás del contenido */
  dim: number;
  /** 0..1 desenfoque del fondo (solo desktop) */
  blur: number;
  /** intensidad de los haces (1 = normal) */
  beam: number;
  /** 0 ámbar → 1 luz blanca fría */
  cool: number;
  /** render estático usado sin 3D (reduced motion, sin WebGL2, antes de que cargue) */
  poster: string;
  /** dónde cae el punto de mira en pantalla (0..1) en horizontal / en vertical */
  focus: [number, number];
  focusP: [number, number];
}
export interface Key extends Look { y: number; id: string }
export type Mood = Pick<Look, 'dim' | 'blur' | 'beam' | 'cool'>;

export interface StageState {
  /** posición en el recorrido (índice de paso, con decimales dentro de un paso con varios planos) */
  y: number;
  keys: Key[];
  /** 0→1 durante un cambio de paso: mezcla entre la toma congelada al arrancar (snap) y la del destino */
  blend: number;
  /** se incrementa al empezar cada cambio de paso: el 3D congela ahí su toma actual */
  cut: number;
  /** ambiente ya mezclado que usa el 3D (lo calcula main) */
  mood: Mood;
  aim: { x: number; y: number };
  /** color y fuerza extra de los haces cuando hay un evento abierto en la agenda */
  tint: { color: number; k: number };
  /** control de la UI al que apunta un haz (ver stageLight.ts): x, y en pantalla (-1..1), k = intensidad (0 = suelto) */
  focus: { x: number; y: number; k: number };
}

/** Tramo que ocupan los planos de un paso con recorrido (de y a y + TOUR) */
export const TOUR = 0.75;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Arma las paradas en el orden de los pasos */
export function buildKeys(ids: string[], journey: Record<string, Look | Look[]>): Key[] {
  return ids.flatMap((id, i) => {
    const j = journey[id];
    if (!j) throw new Error(`JOURNEY no tiene el paso "${id}"`);
    const list = Array.isArray(j) ? j : [j];
    return list.map((l, k) => ({ ...l, id, y: i + (list.length > 1 ? (k / (list.length - 1)) * TOUR : 0) }));
  });
}

/** Tramo actual: paradas a y b, avance de cámara k (con pausa en cada parada) y ambiente interpolado. */
export function sample(keys: Key[], y: number) {
  let i = 0;
  while (i < keys.length - 2 && y >= keys[i + 1].y) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const t = b.y > a.y ? clamp((y - a.y) / (b.y - a.y)) : 0;
  const k = easeInOut(smooth(0.15, 0.85, t));
  return {
    a, b, k,
    dim: lerp(a.dim, b.dim, k), blur: lerp(a.blur, b.blur, k), beam: lerp(a.beam, b.beam, k), cool: lerp(a.cool, b.cool, k),
    nearest: t < 0.5 ? a : b,
  };
}
