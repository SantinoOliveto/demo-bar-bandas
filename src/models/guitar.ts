// Guitarras procedurales: eléctrica de cuerpo macizo (sunburst / negra) y acústica dreadnought.
// Ejes: cuerpo centrado en el origen, tapa mirando a +z, mástil hacia +y. Unidades en metros.
import * as THREE from 'three';
import { M, Q, S, woodMap, lacquer } from './materials';
import { pxTex, fbm, mix, smooth } from './tex';

export type GuitarKind = 'burst' | 'black' | 'acoustic';

// Contornos (mitad derecha + izquierda, sentido horario). La eléctrica es asimétrica (cutaway a la derecha).
const ELECTRIC = (() => {
  // silueta de cuerpo macizo de cutaway simple: lado grave (x<0) completo, lado agudo con cuerno y cutaway
  const bass = [[-0.046, 0.175], [-0.078, 0.178], [-0.106, 0.167], [-0.123, 0.143], [-0.128, 0.108], [-0.123, 0.072], [-0.118, 0.042], [-0.126, 0.012],
    [-0.145, -0.027], [-0.16, -0.072], [-0.166, -0.122], [-0.16, -0.176], [-0.14, -0.217], [-0.105, -0.246], [-0.055, -0.261]];
  const lower = bass.slice(7).reverse().map(([x, y]) => [-x, y]);
  return [...bass, [0, -0.264], ...lower, [0.12, 0.075], [0.121, 0.11], [0.112, 0.14], [0.098, 0.16], [0.083, 0.167], [0.07, 0.16], [0.062, 0.142], [0.056, 0.118], [0.048, 0.108], [0.045, 0.13], [0.045, 0.175]];
})();
const ACOUSTIC = (() => {
  const r = [[0.03, 0.212], [0.1, 0.205], [0.138, 0.17], [0.145, 0.11], [0.126, 0.04], [0.136, -0.02], [0.184, -0.1], [0.196, -0.18], [0.172, -0.25], [0.1, -0.286]];
  return [...r, [0, -0.292], ...r.slice().reverse().map(([x, y]) => [-x, y])];
})();

function outline(pts: number[][], n = 220) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  return c.getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector2(p.x, p.y));
}

function bounds(pts: THREE.Vector2[]) {
  const b = new THREE.Box2().setFromPoints(pts);
  return { minX: b.min.x, minY: b.min.y, w: b.max.x - b.min.x, h: b.max.y - b.min.y };
}

/** Tapa sunburst con figura de arce flameado */
function burstTop(b: ReturnType<typeof bounds>) {
  return pxTex(Q.tex, Q.tex, (u, v) => {
    const x = b.minX + u * b.w, y = b.minY + (1 - v) * b.h;
    const r = Math.hypot(x / 0.16, (y + 0.06) / 0.2);
    const flame = Math.sin(y * 70 + fbm(x * 9, y * 3, 4) * 9 + Math.abs(x) * 25) * 0.5 + 0.5;
    const fine = fbm(x * 400, y * 12, 3);
    let c = mix([238, 170, 62], [196, 96, 24], smooth(0.2, 0.62, r));
    c = mix(c, [58, 18, 6], smooth(0.55, 0.95, r));
    c = mix(c, [24, 8, 3], smooth(0.92, 1.05, r));
    const k = 0.84 + flame * 0.26 * (1 - smooth(0.7, 1, r)) + (fine - 0.5) * 0.12;
    return c.map((q) => Math.min(255, q * k)) as any;
  });
}

/** Tapa de abeto con roseta, boca y golpeador carey dibujados */
function spruceTop(b: ReturnType<typeof bounds>) {
  const base = pxTex(Q.tex, Q.tex, (u, v) => {
    const x = b.minX + u * b.w;
    const g = Math.sin(x * 900 + fbm(u * 4, v * 30, 3) * 6) * 0.5 + 0.5;
    const c = mix([226, 188, 128], [196, 150, 88], Math.pow(g, 6) * 0.8 + fbm(u * 20, v * 2, 3) * 0.2);
    return c;
  });
  const img = base.image as HTMLCanvasElement;
  const ctx = img.getContext('2d')!;
  const W = img.width, H = img.height;
  const P = (x: number, y: number) => [((x - b.minX) / b.w) * W, (1 - (y - b.minY) / b.h) * H];
  const [hx, hy] = P(0, 0.075);
  const R = (0.05 / b.w) * W;
  // golpeador carey
  ctx.save();
  const g = ctx.createRadialGradient(hx + R * 1.4, hy + R * 0.6, 2, hx + R * 1.4, hy + R * 0.6, R * 1.6);
  g.addColorStop(0, '#3a1306'); g.addColorStop(0.5, '#5c2009'); g.addColorStop(1, '#1d0903');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(hx + R * 1.25, hy + R * 0.85, R * 0.95, R * 1.5, -0.5, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(${120 + Math.random() * 80},${50 + Math.random() * 30},10,0.15)`; ctx.beginPath(); ctx.ellipse(hx + R * (0.6 + Math.random() * 1.3), hy + R * (-0.3 + Math.random() * 2.2), 6, 2, Math.random() * 3, 0, 7); ctx.fill(); }
  ctx.restore();
  // roseta
  [1.32, 1.24, 1.18, 1.12].forEach((k, i) => { ctx.strokeStyle = i % 2 ? '#1a0f08' : '#e9dcc0'; ctx.lineWidth = i === 1 ? R * 0.06 : R * 0.025; ctx.beginPath(); ctx.arc(hx, hy, R * k, 0, Math.PI * 2); ctx.stroke(); });
  // boca
  const hg = ctx.createRadialGradient(hx, hy, R * 0.2, hx, hy, R);
  hg.addColorStop(0, '#000'); hg.addColorStop(0.85, '#0b0705'); hg.addColorStop(1, '#3d2614');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, R, 0, Math.PI * 2); ctx.fill();
  base.needsUpdate = true;
  return base;
}

/** Cilindro fino entre dos puntos (cuerdas, caños) */
export function rod(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 8) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, Math.max(12, seg), 1), mat); // mínimo 12 lados: sin facetas en pies y varillas
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

export function buildGuitar(kind: GuitarKind) {
  const g = new THREE.Group();
  const acoustic = kind === 'acoustic';
  const pts = outline(acoustic ? ACOUSTIC : ELECTRIC);
  const b = bounds(pts);
  const depth = acoustic ? 0.1 : 0.044;
  const bev = acoustic ? 0.004 : 0.007;

  // ---- Cuerpo ----
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: S(6), curveSegments: S(48), steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  let topMat: THREE.Material;
  if (kind === 'black') topMat = lacquer(0x060606);
  else {
    const map = acoustic ? spruceTop(b) : burstTop(b);
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    map.repeat.set(1 / b.w, 1 / b.h);
    map.offset.set(-b.minX / b.w, -b.minY / b.h);
    topMat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03 });
  }
  const sideMat = kind === 'black' ? lacquer(0x060606)
    : new THREE.MeshPhysicalMaterial({ map: woodMap([70, 24, 10], [30, 10, 4], 30, 512, 512, 'side'), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const body = new THREE.Mesh(geo, [topMat, sideMat]);
  g.add(body);
  const front = depth / 2 + bev;

  // Filete (binding) crema sobre el borde de la tapa
  const bindCurve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 1.012, p.y * 1.008 - 0.0004, front - bev * 0.6)), true);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(bindCurve, S(260), 0.0022, 6, true), M.cream()));

  // ---- Mástil ----
  const scale = acoustic ? 0.645 : 0.628;
  const bridgeY = acoustic ? -0.13 : -0.065;
  const nutY = bridgeY + scale;
  const fbEnd = acoustic ? 0.15 : 0.118;
  const len = nutY - fbEnd;
  const wNut = 0.043, wEnd = acoustic ? 0.056 : 0.057;
  const lift = acoustic ? 0.001 : 0.012;
  const fbZ = front + lift + 0.003;
  const width = (y: number) => THREE.MathUtils.lerp(wEnd, wNut, (y - fbEnd) / len);

  const fbGeo = new THREE.BoxGeometry(1, len, 0.006, 1, 8, 1);
  fbGeo.translate(0, fbEnd + len / 2, 0);
  const fp = fbGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) fp.setX(i, fp.getX(i) * width(fp.getY(i)));
  fbGeo.computeVertexNormals();
  const rosewood = new THREE.MeshStandardMaterial({ map: woodMap([52, 30, 20], [22, 12, 8], 60, 256, 1024, 'rw'), roughness: 0.55 });
  const fb = new THREE.Mesh(fbGeo, rosewood);
  fb.position.z = fbZ;
  g.add(fb);

  // Parte trasera del mástil (media caña)
  const nkGeo = new THREE.CylinderGeometry(1, 1, len + 0.03, S(20), 8, true, Math.PI / 2, Math.PI);
  nkGeo.translate(0, fbEnd + len / 2 + 0.015, 0);
  const np = nkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < np.count; i++) { np.setX(i, np.getX(i) * width(np.getY(i)) * 0.5); np.setZ(i, np.getZ(i) * 0.021); }
  nkGeo.computeVertexNormals();
  const neckMat = kind === 'black' ? lacquer(0x060606) : (sideMat as THREE.Material);
  const neck = new THREE.Mesh(nkGeo, neckMat);
  neck.position.z = fbZ - 0.003;
  g.add(neck);

  // Trastes (instanciados)
  const fretPos: number[] = [];
  for (let n = 1; n <= 22; n++) { const y = nutY - scale * (1 - Math.pow(2, -n / 12)); if (y > fbEnd + 0.004) fretPos.push(y); }
  const frets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0011, 0.0011, 1, 6), M.nickel().clone(), fretPos.length); // clon: ver knobs en gear.ts
  const mtx = new THREE.Matrix4();
  fretPos.forEach((y, i) => {
    mtx.compose(new THREE.Vector3(0, y, fbZ + 0.003), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), new THREE.Vector3(1, width(y), 1));
    frets.setMatrixAt(i, mtx);
  });
  g.add(frets);

  // Incrustaciones de nácar
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xb8b2a4, roughness: 0.25, iridescence: 0.7, iridescenceIOR: 1.6, clearcoat: 1 });
  const fy = (n: number) => nutY - scale * (1 - Math.pow(2, -n / 12));
  [3, 5, 7, 9, 12, 15, 17, 19].forEach((n) => {
    const y = (fy(n) + fy(n - 1)) / 2;
    if (y < fbEnd) return;
    const inl = acoustic
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.001, 16), pearl)
      : new THREE.Mesh(new THREE.BoxGeometry(width(y) * 0.6, (fy(n - 1) - fy(n)) * 0.45, 0.001), pearl);
    if (acoustic) inl.rotation.x = Math.PI / 2;
    inl.position.set(0, y, fbZ + 0.0026);
    g.add(inl);
  });

  // Cejuela
  const nut = new THREE.Mesh(new THREE.BoxGeometry(wNut, 0.005, 0.009), M.cream());
  nut.position.set(0, nutY + 0.0025, fbZ + 0.0015);
  g.add(nut);

  // ---- Clavijero (inclinado hacia atrás) ----
  const head = new THREE.Group();
  head.position.set(0, nutY + 0.005, fbZ - 0.004);
  head.rotation.x = -0.24;
  const hs = new THREE.Shape();
  if (acoustic) {
    hs.moveTo(-0.022, 0); hs.lineTo(-0.038, 0.06); hs.lineTo(-0.042, 0.18); hs.quadraticCurveTo(0, 0.19, 0.042, 0.18); hs.lineTo(0.038, 0.06); hs.lineTo(0.022, 0);
  } else {
    hs.moveTo(-0.0215, 0); hs.bezierCurveTo(-0.04, 0.04, -0.05, 0.1, -0.046, 0.172); hs.quadraticCurveTo(-0.022, 0.19, 0, 0.176);
    hs.quadraticCurveTo(0.022, 0.19, 0.046, 0.172); hs.bezierCurveTo(0.05, 0.1, 0.04, 0.04, 0.0215, 0);
  }
  const hGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3, curveSegments: S(24) });
  hGeo.translate(0, 0, -0.012);
  head.add(new THREE.Mesh(hGeo, kind === 'burst' ? lacquer(0x070606) : neckMat));
  [0.05, 0.095, 0.14].forEach((y) => [-1, 1].forEach((s) => {
    const x = s * (acoustic ? 0.028 : 0.03 + (y - 0.05) * 0.06);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.004, 0.012, 12), M.chrome());
    post.rotation.x = Math.PI / 2; post.position.set(x, y, 0.006); head.add(post);
    const bush = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 16), M.chrome());
    bush.rotation.x = Math.PI / 2; bush.position.set(x, y, 0.002); head.add(bush);
    const gear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.01), M.chrome());
    gear.position.set(x + s * 0.004, y, -0.019); head.add(gear);
    const shaft = rod(new THREE.Vector3(x + s * 0.01, y, -0.019), new THREE.Vector3(x + s * 0.028, y, -0.019), 0.0015, M.chrome());
    head.add(shaft);
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), acoustic ? M.chrome() : M.cream());
    btn.scale.set(0.5, 1, 0.7); btn.position.set(x + s * 0.032, y, -0.019); head.add(btn);
  }));
  g.add(head);

  // ---- Herrajes ----
  const strZ0 = acoustic ? front + 0.011 : front + 0.019;
  const sx = (i: number, spread: number) => (i - 2.5) * spread;
  if (acoustic) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.008), rosewood);
    br.position.set(0, bridgeY - 0.008, front + 0.004); g.add(br);
    const sad = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.003, 0.006), M.cream());
    sad.position.set(0, bridgeY, front + 0.009); g.add(sad);
    for (let i = 0; i < 6; i++) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), M.cream());
      pin.position.set(sx(i, 0.011), bridgeY - 0.016, front + 0.008); g.add(pin);
    }
  } else {
    const ring = (y: number) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.05, 0.004), M.cream()); r.position.set(0, y, front + 0.002); g.add(r);
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.039, 0.008), M.chrome()); cover.position.set(0, y, front + 0.006); g.add(cover);
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.002, 10), M.nickel());
        p.rotation.x = Math.PI / 2; p.position.set(sx(i, 0.0102), y + 0.008, front + 0.0105); g.add(p);
      }
    };
    ring(0.085); ring(-0.018);
    // puente tune-o-matic + cordal
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.009, 0.007), M.chrome());
    bridge.position.set(0, bridgeY, front + 0.013); g.add(bridge);
    for (let i = 0; i < 6; i++) { const sd = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.004), M.nickel()); sd.position.set(sx(i, 0.0104), bridgeY, front + 0.0175); g.add(sd); }
    [-1, 1].forEach((s) => { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.013, 10), M.chrome()); post.rotation.x = Math.PI / 2; post.position.set(s * 0.046, bridgeY, front + 0.006); g.add(post); });
    const stop = rod(new THREE.Vector3(-0.044, bridgeY - 0.045, front + 0.009), new THREE.Vector3(0.044, bridgeY - 0.045, front + 0.009), 0.0045, M.chrome(), 16);
    g.add(stop);
    // perillas "top hat" doradas
    const knobProfile = [[0, 0], [0.0125, 0], [0.0125, 0.003], [0.0095, 0.004], [0.0092, 0.016], [0.007, 0.018], [0, 0.018]].map(([x, y]) => new THREE.Vector2(x, y));
    const knobGeo = new THREE.LatheGeometry(knobProfile, S(28));
    const amber = new THREE.MeshPhysicalMaterial({ color: 0xb87a22, roughness: 0.18, clearcoat: 1, metalness: 0.3 }); // sin transmission: forzaría un pase extra de toda la escena
    [[0.07, -0.135], [0.118, -0.11], [0.08, -0.19], [0.128, -0.165]].forEach(([x, y]) => {
      const k = new THREE.Mesh(knobGeo, amber); k.rotation.x = Math.PI / 2; k.position.set(x, y, front); g.add(k);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.0008, 20), M.gold()); cap.rotation.x = Math.PI / 2; cap.position.set(x, y, front + 0.0182); g.add(cap);
    });
    // selector
    const tg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.002, 24), M.cream()); tg.rotation.x = Math.PI / 2; tg.position.set(-0.09, 0.115, front + 0.001); g.add(tg);
    g.add(rod(new THREE.Vector3(-0.09, 0.115, front), new THREE.Vector3(-0.092, 0.12, front + 0.022), 0.0013, M.chrome()));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), M.cream()); tip.position.set(-0.092, 0.12, front + 0.023); g.add(tip);
  }

  // ---- Cuerdas ----
  const strMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c8, metalness: 1, roughness: 0.25 });
  const startY = acoustic ? bridgeY - 0.014 : bridgeY - 0.045;
  for (let i = 0; i < 6; i++) {
    const r = 0.00028 + (5 - i) * 0.00009;
    const a = new THREE.Vector3(sx(i, acoustic ? 0.011 : 0.0105), startY, acoustic ? front + 0.008 : front + 0.012);
    const m = new THREE.Vector3(sx(i, acoustic ? 0.0105 : 0.0104), bridgeY, strZ0);
    const n = new THREE.Vector3(sx(i, 0.0072), nutY + 0.003, fbZ + 0.0045);
    g.add(rod(a, m, r, strMat, 5));
    g.add(rod(m, n, r, strMat, 5));
  }

  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData = { length: nutY + 0.2 - b.minY, bottom: b.minY - bev };
  return g;
}

/** Soporte de guitarra tipo A (caño negro con gomas) */
export function buildGuitarStand() {
  const g = new THREE.Group();
  const mat = M.blackMetal();
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  [-1, 1].forEach((s) => {
    g.add(rod(P(s * 0.14, 0, 0.14), P(s * 0.03, 0.62, -0.06), 0.008, mat));
    g.add(rod(P(s * 0.14, 0, 0.14), P(s * 0.1, 0.08, 0.2), 0.009, mat));
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), M.rubber()); foot.position.set(s * 0.14, 0.005, 0.14); g.add(foot);
  });
  g.add(rod(P(0, 0.05, -0.2), P(0, 0.62, -0.06), 0.009, mat));
  g.add(rod(P(-0.1, 0.08, 0.2), P(0.1, 0.08, 0.2), 0.011, M.rubber()));
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 16, Math.PI), M.rubber());
  yoke.position.set(0, 0.64, -0.06); yoke.rotation.x = Math.PI / 2; g.add(yoke);
  return g;
}
