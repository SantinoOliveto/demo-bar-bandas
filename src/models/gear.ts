// Equipos: micrófono dinámico, pie, cables, amplificadores combo, monitores, pedalera, consola.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, S, tolex, grilleCloth, micMesh } from './materials';
import { pxTex, drawTex, fbm } from './tex';
import { rod } from './guitar';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const shadows = (g: THREE.Object3D) => { g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

const satin = () => new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.85, roughness: 0.42 });

/** Micrófono dinámico de mano. Eje +y, base en y=0, cápsula arriba (~0.172). */
export function buildMic() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.0098, 0], [0.0106, 0.004], [0.0112, 0.012], [0.0122, 0.06], [0.0165, 0.1], [0.0205, 0.115], [0.0212, 0.122], [0, 0.122]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, S(48)), satin()));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0214, 0.0026, 12, S(48)), M.chrome());
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.123; g.add(ring);
  const foam = new THREE.Mesh(new THREE.SphereGeometry(0.0225, 24, 16), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 }));
  foam.position.y = 0.147; foam.scale.y = 1.05; g.add(foam);
  const cage = micMesh();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0258, S(40), S(28), 0, Math.PI * 2, 0, Math.PI * 0.62), cage);
  ball.position.y = 0.146; g.add(ball);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.0237, 0.0214, 0.026, S(40), 1, true), cage);
  skirt.position.y = 0.136; g.add(skirt);
  // conector XLR
  const xlr = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.03, 20), M.plasticBlack());
  xlr.position.y = -0.015; g.add(xlr);
  const xr = new THREE.Mesh(new THREE.CylinderGeometry(0.0099, 0.0099, 0.004, 20), M.nickel()); xr.position.y = -0.002; g.add(xr);
  return shadows(g);
}

/** Cable con curvas suaves por puntos */
export function cable(points: THREE.Vector3[], r = 0.0035, segs = 120) {
  const c = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.4);
  const m = new THREE.Mesh(new THREE.TubeGeometry(c, S(segs), r, 10, false), M.cable());
  m.castShadow = true;
  return m;
}

/** Pie de micrófono recto con trípode; devuelve el grupo y la punta del mic en coords locales */
export function buildMicStand(height = 1.5, tilt = 0.35, withMic = true) {
  const g = new THREE.Group();
  const mat = M.blackMetal();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    g.add(rod(V(Math.cos(a) * 0.3, 0.012, Math.sin(a) * 0.3), V(0, 0.2, 0), 0.008, mat));
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), M.rubber()); f.position.set(Math.cos(a) * 0.3, 0.012, Math.sin(a) * 0.3); g.add(f);
  }
  g.add(rod(V(0, 0.16, 0), V(0, height * 0.62, 0), 0.0125, mat, 16));
  g.add(rod(V(0, height * 0.6, 0), V(0, height - 0.05, 0), 0.008, M.chrome(), 12));
  const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.05, 16), M.plasticBlack()); clutch.position.y = height * 0.62; g.add(clutch);
  const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.05, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4, side: THREE.DoubleSide }));
  const top = new THREE.Group(); top.position.y = height; top.rotation.x = tilt; g.add(top);
  clip.position.y = 0.02; top.add(clip);
  let tip = V(0, height, 0);
  if (withMic) {
    const mic = buildMic(); mic.position.y = -0.01; top.add(mic);
    tip = top.localToWorld(V(0, 0.17, 0));
  }
  g.userData.top = top;
  g.userData.tip = tip;
  return shadows(g);
}

/** Amplificador combo. style: 'gold' (panel dorado, tela negra) | 'silver' (panel plateado, tela gris) */
export function buildAmp(style: 'gold' | 'silver' = 'gold', w = 0.62, h = 0.5, d = 0.27) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.014), tolex());
  box.position.y = h / 2; g.add(box);
  const fz = d / 2 + 0.0015;
  const panelH = 0.085;
  // tela del parlante
  const gw = w - 0.06, gh = h - panelH - 0.05;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh),
    style === 'gold' ? grilleCloth([58, 52, 42], [10, 9, 8], 'gold') : grilleCloth([92, 92, 94], [24, 24, 26], 'silver'));
  cloth.position.set(0, 0.025 + gh / 2, fz); g.add(cloth);
  // ribete blanco alrededor de la tela
  const rr = new THREE.Shape();
  const r = 0.012, x0 = -gw / 2, y0 = 0, x1 = gw / 2, y1 = gh;
  rr.moveTo(x0 + r, y0); rr.lineTo(x1 - r, y0); rr.quadraticCurveTo(x1, y0, x1, y0 + r); rr.lineTo(x1, y1 - r); rr.quadraticCurveTo(x1, y1, x1 - r, y1);
  rr.lineTo(x0 + r, y1); rr.quadraticCurveTo(x0, y1, x0, y1 - r); rr.lineTo(x0, y0 + r); rr.quadraticCurveTo(x0, y0, x0 + r, y0);
  const pipePts = rr.getSpacedPoints(120).map((p) => V(p.x, p.y + 0.025, fz + 0.002));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pipePts, true), 200, 0.0022, 6, true),
    new THREE.MeshStandardMaterial({ color: style === 'gold' ? 0xe8e1cf : 0xb9b9b9, roughness: 0.4 })));
  // panel de control
  const brushed = pxTex(512, 64, (u, v) => { const x = 170 + fbm(u * 2, v * 200, 3) * 80; return [x, x, x]; }, false);
  const panelMat = new THREE.MeshStandardMaterial({ color: style === 'gold' ? 0xc9a456 : 0xb8b8bc, metalness: 1, roughness: 0.35, roughnessMap: brushed });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, panelH - 0.02, 0.004), panelMat);
  panel.position.set(0, h - panelH / 2 - 0.012, fz); g.add(panel);
  // perillas
  const kp = [[0, 0], [0.012, 0], [0.012, 0.004], [0.0105, 0.018], [0.008, 0.021], [0, 0.021]].map(([x, y]) => new THREE.Vector2(x, y));
  const kGeo = new THREE.LatheGeometry(kp, S(24));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.11 + i * ((w - 0.2) / (n - 1)) * 0.92;
    const k = new THREE.Mesh(kGeo, M.plasticBlack()); k.rotation.x = Math.PI / 2; k.position.set(x, h - panelH / 2 - 0.012, fz); g.add(k);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.001, 16), style === 'gold' ? M.gold() : M.chrome());
    cap.rotation.x = Math.PI / 2; cap.position.set(x, h - panelH / 2 - 0.012, fz + 0.0212); g.add(cap);
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.006, 0.001), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    tick.position.set(x + Math.sin(i * 1.7) * 0.003, h - panelH / 2 - 0.012 + 0.004, fz + 0.0216); tick.rotation.z = -Math.sin(i * 1.7) * 0.7; g.add(tick);
  }
  // jacks de entrada y luz piloto
  [0, 1].forEach((i) => {
    const j = new THREE.Mesh(new THREE.TorusGeometry(0.0065, 0.002, 8, 20), M.chrome()); j.position.set(-w / 2 + 0.045, h - panelH / 2 - 0.025 + i * 0.026, fz + 0.003); g.add(j);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.005, 16), new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.position.copy(j.position).z += 0.0005; g.add(hole);
  });
  const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 12), new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff2a10, emissiveIntensity: 3, roughness: 0.15 }));
  jewel.position.set(w / 2 - 0.04, h - panelH / 2 - 0.012, fz + 0.004); g.add(jewel);
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, 0.012), M.plasticBlack()); sw.position.set(w / 2 - 0.065, h - panelH / 2 - 0.012, fz + 0.005); sw.rotation.x = 0.25; g.add(sw);
  // esquineros metálicos
  const corner = new RoundedBoxGeometry(0.045, 0.045, 0.045, 2, 0.008);
  [-1, 1].forEach((sx) => [0, 1].forEach((sy) => [-1, 1].forEach((sz) => {
    const c = new THREE.Mesh(corner, M.nickel()); c.position.set(sx * (w / 2 - 0.016), sy * h + (sy ? -0.016 : 0.016), sz * (d / 2 - 0.016)); g.add(c);
  })));
  // manija de cuero
  const hc = new THREE.CatmullRomCurve3([V(-0.1, h, 0), V(-0.085, h + 0.04, 0), V(0, h + 0.05, 0), V(0.085, h + 0.04, 0), V(0.1, h, 0)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hc, 40, 0.009, 8, false), new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.5 })));
  [-1, 1].forEach((s) => { const cap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.03), M.nickel()); cap.position.set(s * 0.1, h + 0.003, 0); g.add(cap); });
  return shadows(g);
}

/** Monitor de piso (wedge) */
export function buildWedge(w = 0.55) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0.42, 0); s.lineTo(0.42, 0.12); s.lineTo(0.1, 0.36); s.lineTo(0, 0.36);
  const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3 });
  geo.translate(0, 0, -w / 2); geo.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(geo, tolex()));
  // reja perforada en la cara inclinada
  const perf = drawTex(256, 256, (ctx, W, H) => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000'; for (let y = 4; y < H; y += 8) for (let x = (y / 8) % 2 ? 8 : 4; x < W; x += 8) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); } }, false);
  perf.repeat.set(4, 3);
  const grille = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, 0.37), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.8, roughness: 0.5, alphaMap: perf, alphaTest: 0.5, side: THREE.DoubleSide }));
  const ang = Math.atan2(0.24, 0.32);
  grille.position.set(0, 0.24 + 0.003, 0.26 + 0.003); grille.rotation.x = -(Math.PI / 2 - ang);
  g.add(grille);
  const inner = grille.clone(); inner.material = new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 1 }); inner.position.add(V(0, -0.01, -0.008)); g.add(inner);
  g.position.z = 0;
  return shadows(g);
}

/** Pedalera con pedales de colores y cables cortos */
export function buildPedalboard() {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.035, 0.32, 3, 0.006), new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 1, roughness: 0.35 }));
  board.position.y = 0.0175; board.rotation.x = 0.06; g.add(board);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.002, 0.3), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 }));
  top.position.y = 0.036; top.rotation.x = 0.06; g.add(top);
  const pedal = (x: number, z: number, color: number, w = 0.075, dd = 0.12, knobs = 2) => {
    const p = new THREE.Mesh(new RoundedBoxGeometry(w, 0.05, dd, 3, 0.008), new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.8, metalness: 0.3 }));
    p.position.set(x, 0.063, z); g.add(p);
    const fs = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.014, 16), M.chrome()); fs.position.set(x, 0.095, z + dd * 0.22); g.add(fs);
    for (let i = 0; i < knobs; i++) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 16), M.plasticBlack()); k.position.set(x + (i - (knobs - 1) / 2) * 0.026, 0.094, z - dd * 0.25); g.add(k); }
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 })); led.position.set(x, 0.089, z - dd * 0.02); g.add(led);
  };
  pedal(-0.22, 0.03, 0xd4b21a, 0.07, 0.12, 3);
  pedal(-0.12, 0.03, 0x2d6bb0, 0.07, 0.12, 2);
  pedal(-0.02, 0.03, 0x1b1b1b, 0.07, 0.12, 3);
  // wah
  const wah = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.07, 0.25, 3, 0.012), M.satinBlack()); wah.position.set(0.18, 0.075, 0.0); wah.rotation.x = -0.12; g.add(wah);
  const tread = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.004, 0.2), M.rubber()); tread.position.set(0.18, 0.112, 0.0); tread.rotation.x = -0.12; g.add(tread);
  g.add(cable([V(-0.185, 0.06, 0.03), V(-0.17, 0.09, 0.02), V(-0.155, 0.06, 0.03)], 0.003, 20));
  g.add(cable([V(-0.085, 0.06, 0.03), V(-0.07, 0.09, 0.02), V(-0.055, 0.06, 0.03)], 0.003, 20));
  g.add(cable([V(0.015, 0.06, 0.03), V(0.06, 0.1, 0.0), V(0.125, 0.07, 0.0)], 0.003, 20));
  return shadows(g);
}

/** Consola de mezcla sobre case de rack */
export function buildMixer() {
  const g = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.7 });
  const rack = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.7, 0.55, 3, 0.012), caseMat); rack.position.y = 0.35; g.add(rack);
  const alu = new THREE.MeshStandardMaterial({ color: 0xa8aaae, metalness: 1, roughness: 0.3 });
  [0.01, 0.69].forEach((y) => { const e = new THREE.Mesh(new THREE.BoxGeometry(0.63, 0.02, 0.56), alu); e.position.y = y; g.add(e); });
  // frentes de equipos de rack con leds azules
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.085, 0.01), new THREE.MeshStandardMaterial({ color: 0x18191b, metalness: 0.6, roughness: 0.4 }));
    f.position.set(0, 0.16 + i * 0.12, 0.28); g.add(f);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), new THREE.MeshBasicMaterial({ color: 0x3050ff })); l.position.set(-0.22 + i * 0.03, 0.16 + i * 0.12, 0.286); g.add(l);
  }
  const desk = new THREE.Group(); desk.position.set(0, 0.73, 0.02); desk.rotation.x = 0.18; g.add(desk);
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.05, 0.46, 3, 0.01), new THREE.MeshStandardMaterial({ color: 0x9fa1a6, metalness: 0.8, roughness: 0.35 }));
  desk.add(body);
  const knobGeo = new THREE.CylinderGeometry(0.006, 0.0065, 0.012, 12);
  const cols = 12, rows = 7;
  const knobs = new THREE.InstancedMesh(knobGeo, M.plasticBlack().clone(), cols * rows); // clon: un material compartido entre InstancedMesh y Mesh hace que three recalcule el programa en cada cambio (8 veces por frame, mucha basura)
  const m4 = new THREE.Matrix4();
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { m4.setPosition(-0.26 + c * 0.044, 0.031, -0.2 + r * 0.03); knobs.setMatrixAt(c * rows + r, m4); }
  desk.add(knobs);
  const capCols = [0xd03030, 0x2a7ad0, 0xe0b020, 0x30b050];
  for (let c = 0; c < cols; c++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.002, 0.09), new THREE.MeshBasicMaterial({ color: 0x050505 })); slot.position.set(-0.26 + c * 0.044, 0.026, 0.13); desk.add(slot);
    const fd = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.01), new THREE.MeshStandardMaterial({ color: capCols[c % 4], roughness: 0.4 })); fd.position.set(-0.26 + c * 0.044, 0.032, 0.11 + Math.sin(c * 2.3) * 0.03); desk.add(fd);
  }
  const vu = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.12), new THREE.MeshBasicMaterial({ map: drawTex(32, 128, (ctx) => { for (let i = 0; i < 16; i++) { ctx.fillStyle = i < 3 ? '#ff3020' : i < 6 ? '#ffb020' : '#30ff60'; if (i > 4) ctx.fillRect(4, i * 8, 24, 5); } }) }));
  vu.rotation.x = -Math.PI / 2; vu.position.set(0.26, 0.027, -0.05); desk.add(vu);
  return shadows(g);
}
