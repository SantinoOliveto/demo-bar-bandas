// Fusiona la geometría estática por material para bajar draw calls (de ~1200 a unas pocas decenas).
// Se saltea lo marcado con userData.dynamic, los InstancedMesh, multi-material y transparentes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const drop: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.Material;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && !(mat as THREE.ShaderMaterial).isShaderMaterial && !mat.transparent) {
      let g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
      if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      const key = mat.uuid + m.castShadow;
      if (!buckets.has(key)) buckets.set(key, { mat, geos: [], cast: m.castShadow, receive: m.receiveShadow });
      buckets.get(key)!.geos.push(g);
      drop.push(m);
    }
    o.children.forEach(walk);
  };
  walk(root);
  drop.forEach((m) => m.removeFromParent());
  buckets.forEach(({ mat, geos, cast, receive }) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    root.add(mesh);
  });
}
