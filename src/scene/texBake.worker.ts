// Web Worker: lo pesado del arranque, fuera del hilo de la página. Corre la MISMA secuencia que createHero (hero.ts)
// con la grabación activa y devuelve los píxeles de cada textura en orden (ver texRecord / texReplay en
// models/tex.ts) y la geometría estática ya fusionada (ver mergedArrays en models/merge.ts).
// Repartido en 3 Workers en paralelo (PARTS): el piso (lo más pesado: ~1,1 s de los ~2,7 s en desktop), el resto de
// las texturas base, y la escena con sus texturas y la fusión. Da los mismos píxeles que en serie: de las texturas
// base solo foliage usa rand() y arranca con la semilla inicial igual (floorPlanks no lo toca), y buildVenue
// vuelve a sembrar al empezar.
// Segunda visita: cada parte queda en IndexedDB (funciona también por http en la red local, a diferencia de
// Cache Storage) con la URL del worker como versión: el nombre lleva el hash del código, así que si cambia un
// modelo o una textura no coincide y se rehace. Una entrada por parte: no se acumulan versiones viejas.
import * as THREE from 'three';
import { setQuality, floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh } from '../models/materials';
import { buildVenue } from '../models/stage';
import { texRecord, texTake, texSkip } from '../models/tex';
import { mergedArrays, type Merged } from '../models/merge';

/** mismo orden que en createHero: si cambia uno, cambiá el otro */
export const PRELOAD = [floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh];
/** qué hace cada Worker (bake.ts arranca uno por parte y junta las listas en este orden) */
const PARTS = [[0], [1, 2, 3, 4, 5, 6, 7], 'venue'] as const;
type Out = { list: ImageData[]; merged?: Merged[] };

const db = () => new Promise<IDBDatabase>((ok, ko) => {
  const r = indexedDB.open('whiskey-3d', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('bake');
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
});
const read = (d: IDBDatabase, k: string) => new Promise<{ v: string; out: Out } | undefined>((ok) => {
  const r = d.transaction('bake').objectStore('bake').get(k);
  r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined);
});
const write = (d: IDBDatabase, k: string, v: { v: string; out: Out }) => new Promise<void>((ok) => {
  const tx = d.transaction('bake', 'readwrite');
  tx.objectStore('bake').put(v, k); // put copia el valor en el momento: después se puede transferir
  tx.oncomplete = tx.onerror = tx.onabort = () => ok();
});

function make(part: number, lite: boolean, texSize: number, beams: boolean): Out {
  setQuality(texSize, 1);
  const p = PARTS[part];
  if (p !== 'venue') { texRecord(); for (const i of p) PRELOAD[i](); return { list: texTake() }; }
  texSkip(true); for (const m of PRELOAD) m(); texSkip(false); // los materiales base, sin calcular sus píxeles
  texRecord();
  // logo de mentira del mismo tamaño: el parche del bombo lleva un material propio con el logo y los grupos de la
  // fusión tienen que ser los mismos que en la página (el parche se dibuja allá: no es una textura grabada)
  const venue = buildVenue({ lite, beams, logo: new THREE.Texture(new OffscreenCanvas(860, 604) as unknown as HTMLImageElement) });
  return { list: texTake(), merged: mergedArrays(venue.group) };
}

self.onmessage = async (e: MessageEvent<{ part: number; lite: boolean; texSize: number; beams: boolean }>) => {
  try {
    const { part, lite, texSize, beams } = e.data;
    const key = `${part}|${lite}|${texSize}|${beams}`;
    const d = import.meta.env.DEV || typeof indexedDB === 'undefined' ? null : await db().catch(() => null);
    const got = d ? await read(d, key) : undefined;
    const hit = got?.v === self.location.href;
    let out = hit ? got!.out : undefined, saved: Promise<void> | undefined;
    if (!out) { out = make(part, lite, texSize, beams); if (d) saved = write(d, key, { v: self.location.href, out }); }
    const bufs = [...out.list.map((x) => x.data.buffer), ...(out.merged ?? []).flatMap((m) => [m.position.buffer, m.normal.buffer, m.uv.buffer])];
    postMessage({ ...out, hit }, { transfer: bufs.filter((b) => b.byteLength) as ArrayBuffer[] });
    await saved; // la página no lo termina: se cierra solo cuando terminó de guardar
  } catch (err) {
    postMessage({ error: String(err) });
  }
  self.close();
};
