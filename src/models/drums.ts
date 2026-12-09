// Batería: cuerpos laqueados con herrajes, platillos torneados, fierros y banqueta.
import * as THREE from 'three';
import { M, S, lacquer, cymbalMat, drumHead } from './materials';
import { rod } from './guitar';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SHELL = 0x6e1020; // bordó profundo, como la de la foto

/** Tambor con eje +y, centrado en el origen. front: textura opcional para el parche frontal (bombo) */
export function buildDrum(r: number, depth: number, lugs = 8, front?: THREE.Texture) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, S(64), 1, true), lacquer(SHELL, 0.15));
  g.add(shell);
  const inside = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.995, r * 0.995, depth, S(48), 1, true), new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.8, side: THREE.BackSide }));
  g.add(inside);
  [1, -1].forEach((s) => {
    const y = s * (depth / 2 + 0.004);
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.006, r + 0.006, 0.016, S(64), 1, true), M.chrome());
    (hoop.material as THREE.Material).side = THREE.DoubleSide;
    hoop.position.y = y; g.add(hoop);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(r + 0.006, 0.003, 8, S(64)), M.chrome()); lip.rotation.x = Math.PI / 2; lip.position.y = y + s * 0.008; g.add(lip);
    const headMat = s > 0 && front ? new THREE.MeshStandardMaterial({ map: front, roughness: 0.85, color: 0xdedede, envMapIntensity: 0.4 }) /* mate: que el brillo de los PAR no lave el logo */ : s > 0 ? drumHead() : new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.4 });
    const head = new THREE.Mesh(new THREE.CircleGeometry(r + 0.002, S(64)), headMat);
    head.rotation.x = s > 0 ? -Math.PI / 2 : Math.PI / 2; head.position.y = y; g.add(head);
  });
  // torres de afinación
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const c = Math.cos(a), sn = Math.sin(a);
    const lug = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, Math.min(0.05, depth * 0.3), 6, 16), M.chrome());
    lug.position.set(c * (r + 0.008), 0, sn * (r + 0.008)); g.add(lug);
    [1, -1].forEach((s) => g.add(rod(V(c * (r + 0.009), s * (depth / 2 + 0.012), sn * (r + 0.009)), V(c * (r + 0.009), s * depth * 0.2, sn * (r + 0.009)), 0.0025, M.chrome(), 6)));
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** Platillo. r = radio en metros. Eje +y. */
export function buildCymbal(r: number) {
  const pts: THREE.Vector2[] = [];
  const bell = r * 0.2;
  for (let i = 0; i <= 40; i++) {
    const x = 0.004 + (r - 0.004) * (i / 40);
    let y: number;
    if (x < bell) { const t = x / bell; y = 0.028 * Math.cos(t * Math.PI / 2) ** 0.8 - t * 0.004; }
    else { const t = (x - bell) / (r - bell); y = -0.004 - t * r * 0.085 - Math.sin(t * Math.PI) * 0.004; }
    pts.push(new THREE.Vector2(x, y));
  }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, S(96)), cymbalMat());
  m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16), new THREE.MeshStandardMaterial({ color: 0x5a1a1a, roughness: 1 })); felt.position.y = 0.036; g.add(felt);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.014, 6), M.chrome()); nut.position.y = 0.049; g.add(nut);
  return g;
}

/** Pie de platillo: trípode + caño + platillo inclinado */
export function buildCymbalStand(height: number, r: number, tilt = 0.18, tiltDir = 0) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    g.add(rod(V(Math.cos(a) * 0.3, 0.01, Math.sin(a) * 0.3), V(0, 0.28, 0), 0.008, M.chrome(), 8));
  }
  g.add(rod(V(0, 0.2, 0), V(0, height * 0.6, 0), 0.0125, M.chrome(), 14));
  g.add(rod(V(0, height * 0.6, 0), V(0, height, 0), 0.009, M.chrome(), 12));
  const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 12), M.chrome()); wing.position.y = height * 0.6; g.add(wing);
  const c = buildCymbal(r);
  c.position.y = height + 0.01;
  c.rotation.set(tilt * Math.cos(tiltDir), 0, tilt * Math.sin(tiltDir));
  g.add(c);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

/** Kit completo. Mira a +z (público). front = textura del parche del bombo */
export function buildDrumKit(front?: THREE.Texture) {
  const g = new THREE.Group();
  const kick = buildDrum(0.28, 0.42, 10, front);
  kick.rotation.x = Math.PI / 2; kick.position.set(0, 0.285, 0); g.add(kick);
  [-1, 1].forEach((s) => g.add(rod(V(s * 0.2, 0.17, 0.12), V(s * 0.3, 0.01, 0.24), 0.007, M.chrome(), 8)));
  // toms de rack
  const tom1 = buildDrum(0.152, 0.2, 6); tom1.position.set(0.15, 0.73, 0.0); tom1.rotation.set(-0.42, 0, -0.12); g.add(tom1);
  const tom2 = buildDrum(0.165, 0.22, 6); tom2.position.set(-0.17, 0.75, 0.0); tom2.rotation.set(-0.42, 0, 0.12); g.add(tom2);
  g.add(rod(V(0, 0.56, 0.02), V(0, 0.66, 0.02), 0.011, M.chrome()));
  // floor tom
  const ft = buildDrum(0.2, 0.36, 8); ft.position.set(-0.5, 0.45, -0.35); g.add(ft);
  [0, 1, 2].forEach((i) => { const a = i * 2.1 + 0.4; g.add(rod(V(-0.5 + Math.cos(a) * 0.22, 0.5, -0.35 + Math.sin(a) * 0.22), V(-0.5 + Math.cos(a) * 0.25, 0.01, -0.35 + Math.sin(a) * 0.25), 0.006, M.chrome(), 8)); });
  // redoblante
  const sn = buildDrum(0.178, 0.14, 10); sn.position.set(0.3, 0.62, -0.38); sn.rotation.x = -0.1; g.add(sn);
  [0, 1, 2].forEach((i) => { const a = i * 2.1; g.add(rod(V(0.3, 0.52, -0.38), V(0.3 + Math.cos(a) * 0.22, 0.01, -0.38 + Math.sin(a) * 0.22), 0.006, M.chrome(), 8)); });
  // hi-hat
  const hh = new THREE.Group(); hh.position.set(0.65, 0, -0.35); g.add(hh);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; hh.add(rod(V(Math.cos(a) * 0.25, 0.01, Math.sin(a) * 0.25), V(0, 0.3, 0), 0.007, M.chrome(), 8)); }
  hh.add(rod(V(0, 0.2, 0), V(0, 0.95, 0), 0.011, M.chrome(), 12));
  const h1 = buildCymbal(0.178); h1.position.y = 0.88; hh.add(h1);
  const h2 = buildCymbal(0.178); h2.position.y = 0.91; hh.add(h2);
  const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.26), M.blackMetal()); pedal.position.set(0, 0.03, -0.18); pedal.rotation.x = -0.15; hh.add(pedal);
  // platillos
  const crash = buildCymbalStand(1.32, 0.229, 0.3, 0.8); crash.position.set(0.48, 0, 0.18); g.add(crash);
  const ride = buildCymbalStand(1.12, 0.254, 0.22, 2.2); ride.position.set(-0.62, 0, 0.05); g.add(ride);
  // banqueta
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.08, S(40)), new THREE.MeshPhysicalMaterial({ color: 0x0a0a0a, roughness: 0.45, sheen: 0.5 }));
  seat.position.set(0, 0.5, -0.82); g.add(seat);
  g.add(rod(V(0, 0.46, -0.82), V(0, 0.2, -0.82), 0.014, M.chrome()));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; g.add(rod(V(0, 0.22, -0.82), V(Math.cos(a) * 0.25, 0.01, -0.82 + Math.sin(a) * 0.25), 0.008, M.chrome(), 8)); }
  // pedal de bombo
  const kp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.28), M.blackMetal()); kp.position.set(0, 0.04, -0.38); kp.rotation.x = -0.18; g.add(kp);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
