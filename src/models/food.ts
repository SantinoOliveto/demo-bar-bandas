// Carta: pinta tirada, hamburguesa, old fashioned, fernet con coca y picada.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { S } from './materials';
import { pxTex, normalTex, fbm, vnoise, mix, rand, rr, setSeed, smooth } from './tex';

const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sh = (g: THREE.Object3D) => { g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Vaso por perfil exterior; genera pared con espesor (afuera + adentro) */
function glassFromProfile(outer: [number, number][], wall = 0.0025, base = 0.008) {
  const inner = outer.slice().reverse().map(([x, y]) => [Math.max(0.001, x - wall), Math.max(base, y)] as [number, number]);
  const pts = [V2(0, 0), ...outer.map(([x, y]) => V2(x, y)), ...inner.map(([x, y]) => V2(x, y)), V2(0, base)];
  return new THREE.Mesh(new THREE.LatheGeometry(pts, S(96)), glassMat());
}
// Vidrio con transmisión real. Ojo: en three.js un material transmisivo solo "ve" objetos opacos,
// por eso los líquidos y el hielo de adentro son opacos (con emisión que simula el contraluz).
const glassMat = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transmission: 1, thickness: 0.004, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.6 });

/** Líquido: opaco con brillo interno (simula el contraluz que atraviesa cerveza o whisky).
 *  `edge` oscurece los bordes (más camino de luz a través del líquido), como en un vaso real. */
function liquid(profile: [number, number][], top: number, color: number, glow: number, edge = 0.25) {
  const pts = [V2(0, profile[0][1]), ...profile.filter(([, y]) => y <= top).map(([x, y]) => V2(x, y))];
  const last = profile.find(([, y]) => y >= top) ?? profile[profile.length - 1];
  pts.push(V2(last[0], top), V2(0, top));
  const c = new THREE.Color(color);
  // gradiente: más luminoso arriba y en el centro, bordes más densos
  const em = pxTex(128, 256, (u, v) => {
    const side = Math.abs(Math.sin(u * Math.PI * 2));
    const k = (0.5 + 0.5 * v) * (1 - edge + edge * side) * (0.94 + 0.06 * fbm(u * 6, v * 20, 2));
    return [c.r * 255 * k, c.g * 255 * k, c.b * 255 * k];
  });
  em.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.Mesh(new THREE.LatheGeometry(pts, S(80)), new THREE.MeshPhysicalMaterial({
    color: c.clone().multiplyScalar(0.08), roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: glow,
  }));
}

/** Hielo "opaco": casi sin difuso, reflejo fuerte y un brillo teñido del trago */
const iceMat = (tint: number) => new THREE.MeshPhysicalMaterial({
  color: 0x3a3a3a, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: tint, emissiveIntensity: 0.45, envMapIntensity: 2.2,
  normalMap: normalTex(128, 128, (u, v) => fbm(u * 5, v * 5, 3), 2), normalScale: new THREE.Vector2(0.4, 0.4),
});

/** Gotitas de condensación sobre la superficie de un perfil */
function droplets(radiusAt: (y: number) => number, y0: number, y1: number, n: number) {
  const geo = new THREE.SphereGeometry(1, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.02, thickness: 0.003, ior: 1.33, envMapIntensity: 2 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const y = rr(y0, y1), a = rand() * Math.PI * 2, R = radiusAt(y) + 0.0002;
    q.setFromUnitVectors(up, V3(Math.cos(a), 0, Math.sin(a)));
    const s = rand() < 0.1 ? rr(0.0015, 0.0028) : rr(0.0004, 0.0011);
    m.compose(V3(Math.cos(a) * R, y, Math.sin(a) * R), q, V3(s, s * 0.6, s * (rand() < 0.15 ? 1.8 : 1)));
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/** Tabla de madera: veta suave a lo largo, cantos biselados y algo más oscuros, marcas de cuchillo */
function board(w: number, h: number, d: number, key: string) {
  const map = pxTex(1024, 512, (u, v) => {
    const n = fbm(u * 3, v * 10, 4);
    const ring = Math.sin((v * 7 + n * 2.2 + Math.sin(u * 2.3) * 0.15) * Math.PI * 2) * 0.5 + 0.5;
    const fine = fbm(u * 2, v * 160, 2);
    let c = mix([124, 88, 60], [78, 52, 32], Math.pow(ring, 2.2) * 0.55 + fine * 0.35);
    const cut = rand() < 0.0009 ? 0.82 : 1; // marcas de uso
    return c.map((x) => x * cut) as [number, number, number];
  });
  map.anisotropy = 16;
  const rough = pxTex(512, 256, (u, v) => { const x = 150 + fbm(u * 8, v * 40, 3) * 80; return [x, x, x]; }, false);
  const nrm = normalTex(512, 256, (u, v) => fbm(u * 3, v * 120, 3) * 0.6 + fbm(u * 20, v * 20, 2) * 0.4, 1.2);
  const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.62, roughnessMap: rough, normalMap: nrm, normalScale: V2(0.35, 0.35), clearcoat: 0.15, clearcoatRoughness: 0.5, sheen: 0.2, sheenColor: new THREE.Color(0x8a5a30) });
  mat.name = key;
  const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, Math.min(h * 0.45, 0.012)), mat);
  b.position.y = h / 2;
  return b;
}

export function buildBeer() {
  setSeed(7);
  const g = new THREE.Group();
  // pinta nonic con fondo grueso
  const prof: [number, number][] = [[0.03, 0], [0.0318, 0.003], [0.031, 0.012], [0.036, 0.06], [0.041, 0.11], [0.0445, 0.128], [0.047, 0.138], [0.0442, 0.148], [0.0445, 0.16]];
  g.add(glassFromProfile(prof, 0.0022, 0.014));
  const inner: [number, number][] = prof.map(([x, y]) => [x - 0.0024, Math.max(0.014, y)]);
  // rubia: ámbar dorado, bordes más densos
  g.add(liquid(inner, 0.134, 0xf0a22a, 1.2, 0.32));
  // espuma: corona cremosa de ~1,5 cm, apenas por encima del borde, con burbujas en la superficie
  const foamTop = normalTex(512, 256, (u, v) => {
    const big = vnoise(u * 90, v * 45), small = vnoise(u * 420, v * 210);
    return 1 - Math.pow(big, 3) * 0.6 - Math.pow(small, 4) * 0.4;
  }, 3);
  const fr = 0.0436, foamPts = [V2(0, 0)];
  for (let i = 0; i <= 12; i++) foamPts.push(V2(fr - 0.0004 * (i / 12), (i / 12) * 0.014));
  for (let i = 1; i <= 18; i++) { const t = i / 18; foamPts.push(V2((fr - 0.0004) * Math.cos(t * Math.PI / 2) + 0.0001, 0.014 + Math.sin(t * Math.PI / 2) * 0.0055)); }
  const foamGeo = new THREE.LatheGeometry(foamPts, S(96));
  const fp = foamGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i); if (y > 0.013) fp.setY(i, y + (fbm(x * 160 + 3, z * 160, 3) - 0.5) * 0.0022); }
  foamGeo.computeVertexNormals();
  const foamMap = pxTex(256, 256, (u, v) => { const x = 236 - fbm(u * 30, v * 30, 3) * 22 - v * 18; return [x, x * 0.96, x * 0.86]; });
  const foam = new THREE.Mesh(foamGeo, new THREE.MeshPhysicalMaterial({ map: foamMap, roughness: 0.62, normalMap: foamTop, normalScale: V2(0.8, 0.8), sheen: 1, sheenColor: new THREE.Color(0xfff6e0), sheenRoughness: 0.4 }));
  foam.position.y = 0.131; g.add(foam);
  // burbujas subiendo en hilos desde el fondo
  const N = 260;
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshPhysicalMaterial({ color: 0xfff0c8, roughness: 0.05, emissive: 0xffd890, emissiveIntensity: 0.35, clearcoat: 1 }), N);
  const m = new THREE.Matrix4();
  for (let i = 0; i < N; i++) {
    const col = i % 18, a = col * 2.4 + rand() * 0.05, rad = 0.004 + (col % 6) * 0.0055;
    const y = 0.02 + rand() * 0.108, s = 0.00025 + (y / 0.13) * 0.0005;
    m.compose(V3(Math.cos(a) * rad + Math.sin(y * 80 + col) * 0.0006, y, Math.sin(a) * rad), new THREE.Quaternion(), V3(s, s, s)); bub.setMatrixAt(i, m);
  }
  g.add(bub);
  g.add(droplets((y) => 0.031 + (y / 0.128) * 0.0135, 0.02, 0.126, 520));
  return sh(g);
}

export function buildBurger() {
  setSeed(11);
  const g = new THREE.Group();
  const b = board(0.34, 0.022, 0.25, 'burger-board');
  g.add(b);
  // papel manteca debajo, apenas arrugado
  const pg = new THREE.PlaneGeometry(0.2, 0.2, 40, 40); pg.rotateX(-Math.PI / 2);
  const pp0 = pg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp0.count; i++) { const x = pp0.getX(i), z = pp0.getZ(i); pp0.setY(i, (fbm(x * 40 + 5, z * 40, 3) - 0.5) * 0.004 + Math.max(0, Math.hypot(x, z) - 0.085) * 0.05); }
  pg.computeVertexNormals();
  const paper = new THREE.Mesh(pg, new THREE.MeshPhysicalMaterial({ color: 0xe8dcc4, roughness: 0.75, sheen: 0.4, side: THREE.DoubleSide, transmission: 0.1, thickness: 0.001 }));
  paper.position.set(0, 0.0235, 0); paper.rotation.y = 0.4; g.add(paper);
  const y0 = 0.025;

  // pan: corteza tostada más oscura arriba, con brillo de huevo; miga clara en el corte
  const crust = (top: boolean) => pxTex(512, 512, (u, v) => {
    const n = fbm(u * 10, v * 10, 4);
    const t = top ? Math.pow(1 - v, 1.1) : Math.pow(v, 1.4);
    return mix([214, 150, 74], [122, 58, 18], Math.min(1, t * 0.95 + (n - 0.5) * 0.3)) as any;
  });
  const crumbBump = pxTex(256, 256, (u, v) => { const x = 128 + (fbm(u * 70, v * 70, 3) - 0.5) * 170; return [x, x, x]; }, false);
  const bunMat = (top: boolean) => new THREE.MeshPhysicalMaterial({ map: crust(top), roughness: top ? 0.42 : 0.75, clearcoat: top ? 0.45 : 0.05, clearcoatRoughness: 0.4, sheen: 0.35, sheenColor: new THREE.Color(0xd8904a), bumpMap: crumbBump, bumpScale: 0.6 });
  const crumbMat = new THREE.MeshStandardMaterial({ map: pxTex(256, 256, (u, v) => { const h = vnoise(u * 60, v * 60) > 0.66 ? 0.82 : 1; const x = (226 - fbm(u * 30, v * 30) * 26) * h; return [x, x * 0.9, x * 0.72]; }), roughness: 0.95, bumpMap: crumbBump, bumpScale: 1.4 });
  // pan de abajo: corteza de lado + tapa de miga (el corte)
  const bot = [V2(0, 0), V2(0.05, 0), V2(0.058, 0.003), V2(0.063, 0.011), V2(0.064, 0.018), V2(0.062, 0.022)];
  const bunB = new THREE.Mesh(new THREE.LatheGeometry(bot, S(72)), bunMat(false)); bunB.position.y = y0; g.add(bunB);
  const cutB = new THREE.Mesh(new THREE.CircleGeometry(0.062, S(72)), crumbMat); cutB.rotation.x = -Math.PI / 2; cutB.position.y = y0 + 0.022; g.add(cutB);

  // medallón: borde irregular, costra dorada arriba y abajo, centro más jugoso
  const pGeo = new THREE.CylinderGeometry(0.069, 0.067, 0.022, S(96), 6);
  const pp = pGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    if (r > 0.001) {
      const k = 1 + (fbm(a * 4 + 10, y * 60, 4) - 0.5) * 0.14 + (vnoise(a * 30, y * 200) - 0.5) * 0.03;
      pp.setX(i, x * k); pp.setZ(i, z * k);
    }
    // bordes redondeados y superficie con relieve
    const edge = smooth(0.05, 0.07, r);
    pp.setY(i, y * (1 - edge * 0.35) + (fbm(x * 120, z * 120, 3) - 0.5) * 0.003);
  }
  pGeo.computeVertexNormals();
  const meat = pxTex(512, 512, (u, v) => {
    const n = fbm(u * 50, v * 50, 5), char = fbm(u * 9 + 3, v * 9, 3);
    let c = mix([118, 64, 34], [46, 22, 11], n * 0.8 + char * 0.45);
    if (vnoise(u * 160, v * 160) > 0.82) c = mix(c, [150, 92, 52], 0.5); // grasa/fibras más claras
    if (rand() < 0.015) c = [22, 12, 7];
    return c as any;
  });
  const meatN = normalTex(512, 512, (u, v) => fbm(u * 60, v * 60, 4) * 0.7 + vnoise(u * 220, v * 220) * 0.3, 6);
  const patty = new THREE.Mesh(pGeo, new THREE.MeshPhysicalMaterial({ map: meat, normalMap: meatN, normalScale: V2(1.2, 1.2), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.35 }));
  patty.position.y = y0 + 0.022 + 0.011; g.add(patty);

  // cheddar derretido: lámina con caída natural en las puntas, más fina en los bordes
  const ch = new THREE.PlaneGeometry(0.132, 0.132, 64, 64);
  ch.rotateX(-Math.PI / 2);
  const cp = ch.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), z = cp.getZ(i), r = Math.hypot(x, z);
    const over = Math.max(0, r - 0.06);
    const drip = over > 0 ? 1 + (fbm(Math.atan2(z, x) * 5, 1, 2) - 0.5) * 0.8 : 1;
    const y = -(over * over * 14 + over * 0.45) * drip;
    const k = r > 0.062 ? 1 - over * 2.4 : 1; // se pega al costado del medallón
    cp.setXYZ(i, x * k, y + (fbm(x * 70, z * 70, 2) - 0.5) * 0.0012, z * k);
  }
  ch.computeVertexNormals();
  const cheese = new THREE.Mesh(ch, new THREE.MeshPhysicalMaterial({ color: 0xf09a1c, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2, transmission: 0.12, thickness: 0.003, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color(0xffc060) }));
  cheese.rotation.y = 0.5; cheese.position.y = y0 + 0.022 + 0.0225; g.add(cheese);

  // tomate: rodaja con piel, pulpa translúcida y lóculos con semillas
  const tomTop = pxTex(512, 512, (u, v) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    if (r > 0.95) return [150, 20, 14];
    if (r > 0.84) return [212, 40, 26];
    const lob = Math.cos(a * 4) * 0.5 + 0.5; // cuatro cámaras
    const inLoc = r > 0.22 && r < 0.72 + 0.04 * lob && Math.abs(((a / (Math.PI / 2)) % 1 + 1) % 1 - 0.5) < 0.38;
    if (inLoc) { const seed = vnoise(u * 90, v * 90) > 0.78 && r > 0.35; return seed ? [236, 200, 120] : [236, 92, 70]; }
    return mix([224, 54, 34], [200, 36, 24], fbm(u * 20, v * 20)) as any;
  });
  const tomMat = new THREE.MeshPhysicalMaterial({ map: tomTop, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, transmission: 0.25, thickness: 0.006, ior: 1.36, sheen: 0.3, sheenColor: new THREE.Color(0xff7050) });
  const tom = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.006, S(64)), [new THREE.MeshPhysicalMaterial({ color: 0xb01a10, roughness: 0.2, clearcoat: 1 }), tomMat, tomMat]);
  tom.position.set(0.012, y0 + 0.022 + 0.026, -0.006); tom.rotation.set(0.04, 0.4, -0.03); g.add(tom);

  // lechuga: hoja ondulada que asoma y cae por los costados, con nervaduras
  const lgS = new THREE.RingGeometry(0.0, 0.074, S(120), 10);
  const lp = lgS.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x);
    const ruffle = Math.sin(a * 11 + Math.sin(a * 3) * 2) * 0.0045 * Math.pow(r / 0.078, 2.2);
    const droop = Math.pow(Math.max(0, r - 0.052), 2) * 9 + Math.max(0, r - 0.052) * 0.2;
    lp.setZ(i, ruffle - droop);
    const k = 1 + (fbm(a * 2, 3, 2) - 0.5) * 0.18 * (r / 0.078);
    lp.setX(i, x * k); lp.setY(i, y * k);
  }
  lgS.rotateX(-Math.PI / 2); lgS.computeVertexNormals();
  const leaf = pxTex(512, 512, (u, v) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    const vein = Math.pow(Math.abs(Math.sin(a * 9 + r * 3)), 40) * smooth(0.3, 0.9, r);
    const c = mix([132, 176, 58], [46, 104, 24], Math.min(1, r * 0.9 + (fbm(u * 24, v * 24) - 0.5) * 0.4));
    return mix(c, [214, 232, 160], vein * 0.7) as any;
  });
  const lettuce = new THREE.Mesh(lgS, new THREE.MeshPhysicalMaterial({ map: leaf, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide, transmission: 0.2, thickness: 0.002, sheen: 0.5, sheenColor: new THREE.Color(0xd8f0a0) }));
  lettuce.position.y = y0 + 0.022 + 0.031; lettuce.rotation.y = 1.1; g.add(lettuce);

  // pan de arriba: domo suave, un poco achatado en la cima, con miga en el corte de abajo
  const yT = y0 + 0.022 + 0.034;
  const prof = [V2(0.0, 0), V2(0.06, 0), V2(0.066, 0.004)];
  const dome = (t: number) => ({ x: 0.066 * Math.cos(t * Math.PI / 2) + 0.0001, y: 0.004 + 0.046 * Math.pow(Math.sin(t * Math.PI / 2), 0.85) });
  for (let i = 1; i <= 28; i++) { const p = dome(i / 28); prof.push(V2(p.x, p.y)); }
  const bunT = new THREE.Mesh(new THREE.LatheGeometry(prof, S(96)), bunMat(true)); bunT.position.y = yT; g.add(bunT);
  const cutT = new THREE.Mesh(new THREE.CircleGeometry(0.06, S(72)), crumbMat); cutT.rotation.x = Math.PI / 2; cutT.position.y = yT + 0.0004; g.add(cutT);
  // semillas de sésamo: distribución pareja (ángulo dorado), apoyadas en la superficie, ~3 mm
  const NS = 120;
  const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshPhysicalMaterial({ color: 0xf4e6c0, roughness: 0.45, clearcoat: 0.5, sheen: 0.3 }), NS);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0);
  for (let i = 0; i < NS; i++) {
    const t = Math.sqrt((i + 0.5) / NS) * 0.78, a = i * GOLDEN + rr(-0.15, 0.15);
    const p = dome(1 - t), p2 = dome(1 - t + 0.01);
    const R = p.x, y = p.y;
    // normal de la superficie del domo en ese punto
    const tn = V2(p2.x - p.x, p2.y - p.y).normalize();
    const n = V3(Math.cos(a) * -tn.y, tn.x, Math.sin(a) * -tn.y).multiplyScalar(-1);
    if (n.y < 0) n.negate();
    q.setFromUnitVectors(up, n).multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * Math.PI));
    m.compose(V3(Math.cos(a) * R, yT + y + 0.0003, Math.sin(a) * R), q, V3(0.0016, 0.0006, 0.001)); seeds.setMatrixAt(i, m);
  }
  g.add(seeds);
  return sh(g);
}

/** Vaso bajo con whisky, hielo grande y piel de naranja */
export function buildOldFashioned() {
  setSeed(5);
  const g = new THREE.Group();
  const prof: [number, number][] = [[0.04, 0], [0.042, 0.003], [0.042, 0.02], [0.043, 0.09], [0.0432, 0.092]];
  g.add(glassFromProfile(prof, 0.003, 0.02));
  const inner: [number, number][] = prof.map(([x, y]) => [x - 0.003, Math.max(0.02, y)]);
  g.add(liquid(inner, 0.058, 0xc8640e, 1.0));
  const ice = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.048, 0.048, 5, 0.009), iceMat(0x8a4a1a));
  ice.position.y = 0.05; ice.rotation.set(0.08, 0.5, 0.05); g.add(ice);
  g.add(droplets(() => 0.0425, 0.005, 0.055, 260));
  return sh(g);
}

/** Vaso largo con fernet con coca y su espuma color crema */
export function buildFernet() {
  setSeed(9);
  const g = new THREE.Group();
  const prof: [number, number][] = [[0.032, 0], [0.033, 0.004], [0.033, 0.015], [0.037, 0.17], [0.0372, 0.172]];
  g.add(glassFromProfile(prof, 0.0025, 0.015));
  const inner: [number, number][] = prof.map(([x, y]) => [x - 0.0026, Math.max(0.015, y)]);
  g.add(liquid(inner, 0.148, 0x3a1206, 0.35));
  const fg = new THREE.CylinderGeometry(0.0343, 0.0342, 0.018, S(64), 4);
  const fp = fg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i); if (y > 0.008) fp.setY(i, y + (1 - (x * x + z * z) / 0.0012) * 0.004 + (fbm(x * 300, z * 300) - 0.5) * 0.003); }
  fg.computeVertexNormals();
  const foam = new THREE.Mesh(fg, new THREE.MeshPhysicalMaterial({ color: 0xc89a6a, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xe8c8a0), normalMap: normalTex(512, 128, (u, v) => vnoise(u * 400, v * 100) * 0.6 + vnoise(u * 140, v * 35) * 0.4, 3) }));
  foam.position.y = 0.155; g.add(foam);
  for (let i = 0; i < 3; i++) {
    const ice = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.026, 0.026, 3, 0.005), iceMat(0x2a1208));
    ice.position.set(Math.cos(i * 2.2) * 0.012, 0.13 - i * 0.012, Math.sin(i * 2.2) * 0.012); ice.rotation.set(i, i * 2, 0.3); g.add(ice);
  }
  g.add(droplets((y) => 0.033 + (y / 0.17) * 0.004, 0.01, 0.15, 450));
  return sh(g);
}

/** Tabla de picada: salame en abanico, jamón crudo plegado, cuñas y cubos de queso, aceitunas en un cuenco, grisines y pan */
export function buildPicada() {
  setSeed(21);
  const g = new THREE.Group();
  g.add(board(0.44, 0.026, 0.27, 'picada-board'));
  const top = 0.026;

  // salame: rodajas finas en abanico, con piel y granos de grasa
  const salMap = pxTex(256, 256, (u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    if (r > 0.95) return [92, 40, 32];
    const fat = vnoise(u * 34, v * 34) > 0.7 || vnoise(u * 70 + 3, v * 70) > 0.8;
    return (fat ? [236, 214, 200] : mix([164, 34, 40], [104, 18, 24], fbm(u * 12, v * 12))) as any;
  });
  const salMat = new THREE.MeshPhysicalMaterial({ map: salMap, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.3 });
  const salSide = new THREE.MeshStandardMaterial({ color: 0x5a2820, roughness: 0.7 });
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + i * 0.22, R = 0.075;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.0025, 36), [salSide, salMat, salMat]);
    s.position.set(-0.16 + Math.cos(a) * R * 0.4 + i * 0.012, top + 0.003 + i * 0.0009, -0.07 + Math.sin(a) * R * 0.5);
    s.rotation.set(-0.12 - i * 0.012, rand() * 3, 0.18); g.add(s);
  }

  // jamón crudo: lonjas finas plegadas en ondas, rosado con veta de grasa en un borde
  const hamMap = pxTex(256, 128, (u, v) => {
    const fat = smooth(0.82, 0.9, v);
    const c = mix([196, 74, 78], [150, 44, 52], fbm(u * 8, v * 30, 3));
    return mix(c, [244, 228, 214], fat) as any;
  });
  const hamMat = new THREE.MeshPhysicalMaterial({ map: hamMap, roughness: 0.32, clearcoat: 0.5, sheen: 0.5, sheenColor: new THREE.Color(0xffb0a0), side: THREE.DoubleSide, transmission: 0.15, thickness: 0.002 });
  for (let k = 0; k < 3; k++) {
    const hg = new THREE.PlaneGeometry(0.12, 0.04, 60, 8);
    const hp = hg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const x = hp.getX(i), y = hp.getY(i);
      hp.setZ(i, Math.sin(x * 95 + k) * 0.009 * (0.7 + 0.3 * Math.cos(y * 40)) + (fbm(x * 60, y * 60 + k, 2) - 0.5) * 0.002);
    }
    hg.computeVertexNormals();
    const ham = new THREE.Mesh(hg, hamMat);
    ham.rotation.set(-Math.PI / 2 + 0.25, 0, 0.3 - k * 0.25);
    ham.position.set(-0.07 + k * 0.022, top + 0.012 + k * 0.004, 0.035 + k * 0.012); g.add(ham);
  }

  // queso: cuñas con ojos chicos y cubos de queso de máquina
  const wedgeShape = new THREE.Shape(); wedgeShape.moveTo(0, 0); wedgeShape.lineTo(0.055, 0); wedgeShape.lineTo(0, 0.03);
  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 });
  const cheeseTex = pxTex(256, 256, (u, v) => { const hole = vnoise(u * 16, v * 16) > 0.84; return (hole ? [214, 170, 84] : mix([250, 214, 120], [238, 196, 96], fbm(u * 8, v * 8))) as any; });
  const cheeseMat = new THREE.MeshPhysicalMaterial({ map: cheeseTex, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xfff0c0), transmission: 0.05, thickness: 0.02 });
  for (let i = 0; i < 5; i++) {
    const w = new THREE.Mesh(wedgeGeo, [cheeseMat, cheeseMat]);
    w.rotation.set(-Math.PI / 2, 0, 0.5 + i * 0.12);
    w.position.set(0.06 + i * 0.028, top + 0.0012, -0.085 + (i % 2) * 0.012);
    g.add(w);
  }
  const cubeMat = new THREE.MeshPhysicalMaterial({ color: 0xf2d27a, roughness: 0.6, sheen: 0.3 });
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.018, 0.018, 2, 0.0025), cubeMat);
    c.position.set(0.1 + (i % 4) * 0.021 + rr(-0.003, 0.003), top + 0.009 + (i > 4 ? 0.018 : 0), -0.02 + Math.floor(i / 4) * 0.021); c.rotation.set(rr(-0.08, 0.08), rr(-0.4, 0.4), 0); g.add(c);
  }

  // aceitunas en un cuenco de cerámica
  const bowlPts = [V2(0, 0), V2(0.024, 0), V2(0.03, 0.004), V2(0.036, 0.02), V2(0.037, 0.024), V2(0.034, 0.024), V2(0.032, 0.02), V2(0.026, 0.007), V2(0, 0.006)];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, S(64)), new THREE.MeshPhysicalMaterial({ color: 0xe9e2d6, roughness: 0.25, clearcoat: 0.8 }));
  bowl.position.set(0.15, top, 0.075); g.add(bowl);
  const olMat = new THREE.MeshPhysicalMaterial({ color: 0x4a5a18, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.3 });
  const blackOl = new THREE.MeshPhysicalMaterial({ color: 0x1c1016, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 });
  for (let i = 0; i < 9; i++) {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 20, 14), i % 3 ? olMat : blackOl);
    const a = i * GOLDEN, r = Math.sqrt(i / 9) * 0.02;
    o.scale.set(1, 0.82, 1.32); o.position.set(0.15 + Math.cos(a) * r, top + 0.014 + (i > 5 ? 0.008 : 0), 0.075 + Math.sin(a) * r); o.rotation.set(rand(), rand() * 3, rand()); g.add(o);
  }

  // grisines con textura y leve curvatura
  const stickMat = new THREE.MeshPhysicalMaterial({ map: pxTex(64, 256, (u, v) => mix([226, 176, 104], [176, 116, 52], fbm(u * 4, v * 40, 3)) as any), roughness: 0.6, bumpMap: pxTex(64, 256, (u, v) => { const x = 128 + vnoise(u * 8, v * 60) * 120; return [x, x, x]; }, false), bumpScale: 1.5 });
  for (let i = 0; i < 5; i++) {
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(V3((t - 0.5) * 0.2, Math.sin(t * Math.PI) * 0.002 * (i % 2 ? 1 : -1), Math.sin(t * 3 + i) * 0.002)); }
    const s = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0042, 8), stickMat);
    s.rotation.y = 0.12 + rr(-0.06, 0.06); s.position.set(0.0, top + 0.0045 + (i % 2) * 0.007, 0.112 - i * 0.008); g.add(s);
  }
  // pan casero: rodajas con corteza y miga
  const crumb = new THREE.MeshStandardMaterial({ map: pxTex(256, 256, (u, v) => { const hole = vnoise(u * 50, v * 50) > 0.7 ? 0.78 : 1; const x = (232 - fbm(u * 20, v * 20) * 30) * hole; return [x, x * 0.9, x * 0.74]; }), roughness: 0.95 });
  const crustM = new THREE.MeshStandardMaterial({ color: 0x9a5a22, roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 40), [crustM, crumb, crumb]);
    sl.scale.set(1.25, 1, 0.9); sl.rotation.set(0.35, 0.3, 0.1);
    sl.position.set(-0.165 + i * 0.016, top + 0.012 + i * 0.003, 0.07 - i * 0.004); g.add(sl);
  }
  return sh(g);
}
