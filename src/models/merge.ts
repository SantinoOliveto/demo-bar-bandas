// Fusiona la geometría estática por material para bajar draw calls (de ~1200 a unas pocas decenas).
// Se saltea lo marcado con userData.dynamic, los InstancedMesh, multi-material y transparentes.
// La fusión es lo que más tarda del armado en el hilo de la página (~1,5 s con CPU 4x): el Worker de las texturas
// arma la misma escena y la fusiona (mergedArrays); la página solo agrupa igual y usa esos arreglos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Bucket = { mat: THREE.Material; meshes: THREE.Mesh[]; cast: boolean; receive: boolean };
/** geometría fusionada de un grupo, hecha en el Worker. sig identifica el grupo (ver sig()) */
export interface Merged { sig: number; position: Float32Array; normal: Float32Array; uv: Float32Array }

/** Materiales con los mismos parámetros (y las mismas texturas) dibujan igual: van al mismo grupo aunque sean objetos
 *  distintos. Muchos modelos crean su propio negro, blanco o metal: así el plano general pasa de ~96 draw calls de
 *  geometría fija a ~45, con la misma imagen */
const SKIP = new Set(['uuid', 'name', 'id', 'version', 'userData', '_listeners']);
const matKey = (m: THREE.Material) => m.type + Object.entries(m).map(([k, v]) => {
  if (SKIP.has(k)) return '';
  const o = v as { isColor?: boolean; isTexture?: boolean; r: number; g: number; b: number; uuid: string } | null;
  return `${k}:${o?.isColor ? `${o.r},${o.g},${o.b}` : o?.isTexture ? o.uuid : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`;
}).join('|');

/** mallas fusionables agrupadas por material, en orden de recorrido (el mismo en la página y en el Worker) */
function buckets(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const out = new Map<string, Bucket>();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.Material;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && !(mat as THREE.ShaderMaterial).isShaderMaterial && !mat.transparent) {
      const key = matKey(mat) + m.castShadow + m.receiveShadow;
      if (!out.has(key)) out.set(key, { mat, meshes: [], cast: m.castShadow, receive: m.receiveShadow });
      out.get(key)!.meshes.push(m);
    }
    o.children.forEach(walk);
  };
  walk(root);
  return [...out.values()];
}

/** huella del grupo: vértices y posiciones de sus mallas. Si la escena del Worker no es idéntica, no coincide */
const sig = (b: Bucket) => b.meshes.reduce((s, m) => s + (m.geometry.index?.count ?? m.geometry.attributes.position.count) + m.matrixWorld.elements.reduce((a, e, i) => a + e * (i + 1), 0), 0);

function mergeBucket(b: Bucket, inv: THREE.Matrix4) {
  const geos = b.meshes.map((m) => {
    let g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

/** Worker: la fusión de cada grupo como arreglos transferibles */
export function mergedArrays(root: THREE.Object3D): Merged[] {
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  return buckets(root).map((b) => {
    const g = mergeBucket(b, inv), a = (k: string) => (g?.attributes[k].array as Float32Array) ?? new Float32Array(0);
    return { sig: sig(b), position: a('position'), normal: a('normal'), uv: a('uv') };
  });
}

/** pause (opcional) se espera entre grupos: en la página reparte el trabajo en tareas cortas.
 *  pre: la fusión ya hecha en el Worker; se usa solo si todos los grupos coinciden (si no, se fusiona acá) */
export async function mergeStatic(root: THREE.Object3D, pause?: () => Promise<unknown>, pre?: Merged[] | null) {
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bs = buckets(root);
  const usePre = !!pre && pre.length === bs.length && bs.every((b, i) => Math.abs(pre[i].sig - sig(b)) <= 1e-6 * Math.abs(pre[i].sig));
  if (pre && !usePre && import.meta.env.DEV) console.warn('[merge] la escena del Worker no coincide: se fusiona en la página');
  bs.forEach((b) => b.meshes.forEach((m) => m.removeFromParent()));
  let n = 0;
  for (const [i, b] of bs.entries()) {
    let merged: THREE.BufferGeometry | null;
    if (usePre) {
      const p = pre[i];
      merged = p.position.length ? new THREE.BufferGeometry() : null;
      merged?.setAttribute('position', new THREE.BufferAttribute(p.position, 3)).setAttribute('normal', new THREE.BufferAttribute(p.normal, 3)).setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
    } else merged = mergeBucket(b, inv);
    if (merged) {
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.castShadow = b.cast; mesh.receiveShadow = b.receive;
      root.add(mesh);
    }
    if (pause && !usePre && ++n % 2 === 0) await pause();
  }
  return usePre;
}
