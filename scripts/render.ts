// Estudio de renders estáticos. Lo abre scripts/render.mjs con ?id=<pieza>&w=&h=
// También sirve para previsualizar a mano: npm run dev → /scripts/render.html?id=beer
import * as THREE from 'three';
import { setupRenderer, createPost } from '../src/scene/post';
import { setQuality } from '../src/models/materials';
import { buildGuitar } from '../src/models/guitar';
import { buildMic, buildAmp, cable } from '../src/models/gear';
import { buildCymbal, buildDrumKit } from '../src/models/drums';
import { buildBeer, buildBurger, buildOldFashioned, buildFernet, buildPicada } from '../src/models/food';
import { buildVenue, SHOTS, ShotKey } from '../src/models/stage';

const q = new URLSearchParams(location.search);
const id = q.get('id') ?? 'beer';
const W = +(q.get('w') ?? 1600), H = +(q.get('h') ?? 1600);
setQuality(2048, 1.6);

const BG = 0x0f0b08; // mismo negro cálido que la página
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 0.01, 60);

/** Pieza de producto: objeto + ángulo de cámara (azimut/elevación en grados) */
type Product = { build: () => THREE.Object3D; az: number; el: number; zoom?: number; aim?: [number, number, number]; rot?: [number, number, number]; fov?: number };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function coiledCable() {
  const g = new THREE.Group();
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 600; i++) { const t = i / 600 * Math.PI * 2 * 4.3; const r = 0.13 + Math.sin(t * 0.37) * 0.012; pts.push(V(Math.cos(t) * r, 0.006 + (i / 600) * 0.03 + Math.sin(t * 3) * 0.003, Math.sin(t) * r * 0.92)); }
  for (let i = 1; i <= 8; i++) pts.push(V(0.15 + i * 0.03, 0.006, Math.sin(i) * 0.03 - 0.02));
  g.add(cable(pts, 0.0035, 900));
  const plug = (p: THREE.Vector3) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xc8c8cc, metalness: 1, roughness: 0.2 }));
    b.rotation.z = Math.PI / 2; b.position.copy(p).add(V(0.025, 0.004, 0)); g.add(b);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0xd8b060, metalness: 1, roughness: 0.2 }));
    tip.rotation.z = Math.PI / 2; tip.position.copy(p).add(V(0.065, 0.004, 0)); g.add(tip);
  };
  plug(pts[pts.length - 1]);
  return g;
}

const products: Record<string, Product> = {
  guitar: { build: () => buildGuitar('burst'), az: -28, el: 12, zoom: 1.05, rot: [-0.25, 0, -0.5] },
  'guitar-body': { build: () => buildGuitar('burst'), az: -24, el: 34, zoom: 2.3, aim: [0.0, -0.18, 0.02], rot: [-0.35, 0, -0.35] },
  mic: { build: buildMic, az: -30, el: 18, zoom: 1.1, rot: [0, 0, -1.2] },
  amp: { build: () => buildAmp('gold'), az: -32, el: 10, zoom: 1.0 },
  cymbal: { build: () => buildCymbal(0.229), az: -10, el: 28, zoom: 0.95, rot: [0.25, 0, 0.1] },
  drums: { build: () => buildDrumKit(), az: 25, el: 14, zoom: 0.95 },
  cable: { build: coiledCable, az: 0, el: 50, zoom: 0.9 },
  beer: { build: buildBeer, az: -15, el: 10, zoom: 0.9 },
  burger: { build: buildBurger, az: -20, el: 18, zoom: 1.05 },
  oldfashioned: { build: buildOldFashioned, az: -20, el: 18, zoom: 1.05 },
  fernet: { build: buildFernet, az: -15, el: 10, zoom: 0.95 },
  picada: { build: buildPicada, az: -25, el: 32, zoom: 1.0 },
};

function studio(obj: THREE.Object3D, p: Product) {
  setupRenderer(renderer, scene, 0.35);
  scene.background = new THREE.Color(BG);
  if (p.rot) obj.rotation.set(...p.rot);
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  obj.position.y -= box.min.y; // apoyado en el piso
  box.setFromObject(obj);
  const size = box.getSize(V(0, 0, 0)), center = box.getCenter(V(0, 0, 0));
  obj.position.x -= center.x; obj.position.z -= center.z; center.x = center.z = 0;
  if (p.aim) center.add(V(...p.aim));
  const radius = size.length() / 2;
  const s = radius;
  // cámara
  const az = THREE.MathUtils.degToRad(p.az), el = THREE.MathUtils.degToRad(p.el);
  camera.fov = p.fov ?? 30;
  const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov) / 2)) / (p.zoom ?? 1) * 0.92;
  const dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  camera.position.copy(center).add(dir.clone().multiplyScalar(dist));
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  // ciclorama (piso que se curva en pared, sin horizonte), girado hacia la cámara.
  // Es opaco y emisivo en el centro: así el vidrio y los líquidos tienen un contraluz cálido que refractar.
  const cyc = cyclorama(s, center.y);
  cyc.rotation.y = az; scene.add(cyc);
  // luces de estudio: key ámbar arriba-izquierda, rims cálidos atrás, relleno tenue
  const rot = (v: THREE.Vector3) => v.applyAxisAngle(V(0, 1, 0), az);
  const key = new THREE.SpotLight(0xffc48a, 60 * s * s, 0, 0.32, 0.9, 2);
  key.position.copy(center).add(rot(V(-2.0, 2.6, 2.4).multiplyScalar(s))); key.target.position.copy(center);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.radius = 8;
  const rim = new THREE.SpotLight(0xff9440, 120 * s * s, 0, 0.3, 0.8, 2);
  rim.position.copy(center).add(rot(V(2.4, 1.4, -2.2).multiplyScalar(s))); rim.target.position.copy(center);
  const rim2 = new THREE.SpotLight(0xffd2a0, 50 * s * s, 0, 0.3, 0.8, 2);
  rim2.position.copy(center).add(rot(V(-2.6, 1.2, -2.0).multiplyScalar(s))); rim2.target.position.copy(center);
  const fill = new THREE.DirectionalLight(0xffe0c0, 0.2); fill.position.copy(rot(V(2, 1, 3)));
  scene.add(key, key.target, rim, rim.target, rim2, rim2.target, fill);
  return createPost(renderer, scene, camera, W, H, 0.06, 1.2).composer;
}

/** Ciclorama: piso + curva + pared, con un brillo emisivo detrás del objeto */
function cyclorama(s: number, cy: number) {
  const D = 8 * s, R = 2.2 * s, back = 1.6 * s, Hh = 10 * s;
  const prof: [number, number][] = []; // (z, y)
  for (let i = 0; i <= 20; i++) prof.push([D - (D - 0) * (i / 20) - back * 0, 0]);
  for (let i = 1; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; prof.push([-Math.sin(a) * R, R - Math.cos(a) * R]); }
  for (let i = 1; i <= 10; i++) prof.push([-R, R + (Hh - R) * (i / 10)]);
  const lens = [0]; for (let i = 1; i < prof.length; i++) lens.push(lens[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const total = lens[lens.length - 1];
  const geo = new THREE.PlaneGeometry(40 * s, 1, 1, prof.length - 1);
  const pa = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const k = Math.round((0.5 - pa.getY(i)) * (prof.length - 1));
    const [z, y] = prof[k];
    pa.setXYZ(i, pa.getX(i), y, z - back);
    uv.setY(i, 1 - lens[k] / total);
  }
  geo.computeVertexNormals();
  // v del punto del perfil a la altura del objeto (sobre la curva/pared)
  let kc = prof.findIndex(([z, y]) => z < 0 && y >= cy * 1.1);
  if (kc < 0) kc = prof.length - 1;
  const vc = lens[kc] / total;
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 512, 1024);
  const gy = vc * 1024, gr = (2.2 * s / total) * 1024 * 1.6;
  ctx.save(); ctx.translate(256, gy); ctx.scale(512 / (40 * s) * (total / 1024), 1);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
  g.addColorStop(0, 'rgb(150,78,22)'); g.addColorStop(0.4, 'rgb(70,34,10)'); g.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const em = new THREE.CanvasTexture(c); em.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x0c0907, roughness: 0.9, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 0.55, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  return m;
}

async function stageShot(key: ShotKey) {
  setupRenderer(renderer, scene, 0.12);
  scene.background = new THREE.Color(0x070504);
  scene.fog = new THREE.FogExp2(0x0d0806, 0.05);
  const logo = await new THREE.TextureLoader().loadAsync('/logo.png');
  logo.colorSpace = THREE.SRGBColorSpace;
  const venue = buildVenue({ logo });
  scene.add(venue.group);
  venue.update(4, new THREE.Vector2(0.1, 0));
  const sh = SHOTS[key];
  camera.fov = sh.fov; camera.position.copy(sh.pos); camera.lookAt(sh.look);
  if (W < H) camera.fov = sh.fov * 1.55; // versión vertical para mobile
  camera.updateProjectionMatrix();
  renderer.toneMappingExposure = 1.05;
  return createPost(renderer, scene, camera, W, H, 0.25, 1.6).composer;
}

(async () => {
  const shot = id.startsWith('stage-') ? (id.slice(6) as ShotKey) : null;
  const composer = shot ? await stageShot(shot) : studio(products[id].build(), products[id]);
  // varios frames: transmisión y sombras necesitan un par de pasadas
  for (let i = 0; i < 3; i++) composer.render();
  (window as any).__png = renderer.domElement.toDataURL('image/png');
})().catch((e) => { (window as any).__err = String(e?.stack ?? e); });
