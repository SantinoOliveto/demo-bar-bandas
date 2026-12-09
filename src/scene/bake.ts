// Lo pesado del arranque en Web Workers (texBake.worker.ts, 3 en paralelo): píxeles de las texturas procedurales y
// geometría estática fusionada. En el build los arranca un script inline del HTML (vite.config.ts) apenas llega la
// página, en paralelo con todo lo demás; si no está, los arranca main.
import type { Merged } from '../models/merge';

export type Baked = { list: ImageData[]; merged: Merged[]; hit?: boolean };
type Part = { list?: ImageData[]; merged?: Merged[]; hit?: boolean } | null;
export const PARTS = 3;

function start(part: number, lite: boolean): Promise<Part> {
  return new Promise((resolve) => {
    try {
      const w = new Worker(new URL('./texBake.worker.ts', import.meta.url), { type: 'module' });
      const dev = import.meta.env.DEV ? location.search : '';
      // el worker se cierra solo (después de guardar en IndexedDB); se termina solo si falla
      w.onmessage = (e) => resolve(e.data);
      w.onerror = () => { w.terminate(); resolve(null); };
      w.postMessage({ part, lite: lite || dev.includes('lite'), texSize: lite ? 512 : 1024, beams: !dev.includes('nobeams') });
    } catch { resolve(null); }
  });
}

/** resultado de los Workers, con las texturas en el orden de createHero; null si falta alguna parte (entonces se
 *  calcula todo en la página: más lento, nunca distinto) */
export function bake(lite: boolean): Promise<Baked | null> {
  if (typeof Worker === 'undefined' || (import.meta.env.DEV && location.search.includes('nobake'))) return Promise.resolve(null);
  const early = (globalThis as { __bake?: Promise<Part>[] }).__bake;
  return Promise.all(early ?? Array.from({ length: PARTS }, (_, i) => start(i, lite))).then((ps) =>
    ps.every((p) => p?.list) && ps[PARTS - 1]!.merged
      ? { list: ps.flatMap((p) => p!.list!), merged: ps[PARTS - 1]!.merged!, hit: ps.every((p) => p!.hit) }
      : null);
}
