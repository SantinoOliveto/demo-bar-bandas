// Materiales compartidos por el escenario 3D y los renders estáticos.
import * as THREE from 'three';
import { pxTex, normalTex, drawTex, fbm, vnoise, mix, smooth, rand, canvas2d } from './tex';

/** Calidad global: el hero en mobile baja resolución de texturas y segmentos. */
export const Q = { tex: 1024, seg: 1 };
export const setQuality = (tex: number, seg: number) => { Q.tex = tex; Q.seg = seg; };
export const S = (n: number) => Math.max(6, Math.round(n * Q.seg));

const cache = new Map<string, any>();
const once = <T>(k: string, f: () => T): T => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));

export const M = {
  chrome: () => once('chrome', () => new THREE.MeshStandardMaterial({ color: 0xe8e8ec, metalness: 1, roughness: 0.12 })),
  nickel: () => once('nickel', () => new THREE.MeshStandardMaterial({ color: 0xcfc9bd, metalness: 1, roughness: 0.22 })),
  gold: () => once('gold', () => new THREE.MeshStandardMaterial({ color: 0xd6a85a, metalness: 1, roughness: 0.28 })),
  blackMetal: () => once('blackMetal', () => new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.7, roughness: 0.45 })),
  satinBlack: () => once('satinBlack', () => new THREE.MeshPhysicalMaterial({ color: 0x0b0b0b, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.15 })),
  rubber: () => once('rubber', () => new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.85 })),
  cable: () => once('cable', () => new THREE.MeshPhysicalMaterial({ color: 0x080808, roughness: 0.45, clearcoat: 0.3 })),
  cream: () => once('cream', () => new THREE.MeshPhysicalMaterial({ color: 0xe9dcc0, roughness: 0.35, clearcoat: 0.5 })),
  plasticBlack: () => once('plasticBlack', () => new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.4 })),
  glass: () => once('glass', () => new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.004, ior: 1.5,
    envMapIntensity: 1.2, specularIntensity: 1, side: THREE.DoubleSide,
  })),
};

/** Laca de batería/guitarra con clearcoat; sparkle opcional */
export function lacquer(color: number, sparkle = 0) {
  return once('lacq' + color + sparkle, () => {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 });
    if (sparkle) m.roughnessMap = pxTex(256, 256, () => { const r = rand() < sparkle ? 0 : 200; return [r, r, r]; }, false);
    return m;
  });
}

// ---------- Texturas reutilizadas ----------

/** Vetas de madera genéricas. base/dark en rgb, escala de vetas */
export function woodMap(base: number[], dark: number[], scale = 18, w = Q.tex, h = Q.tex, key = '') {
  return once('wood' + base + dark + scale + key + w, () => pxTex(w, h, (u, v) => {
    // vetas a lo largo de u
    const n = fbm(u * 2, v * 6, 4);
    const g = Math.sin((v * scale + n * 5) * Math.PI) * 0.5 + 0.5;
    const t = Math.pow(g, 3) * 0.6 + fbm(u * 4, v * 120, 3) * 0.4;
    return mix(base, dark, t);
  }));
}

/** Tolex (vinilo texturado de ampli) */
export function tolex() {
  return once('tolex', () => {
    const s = Q.tex / 2;
    const n = normalTex(s, s, (u, v) => fbm(u * 90, v * 90, 3) * 0.6 + vnoise(u * 300, v * 300) * 0.4, 3);
    n.repeat.set(3, 3);
    return new THREE.MeshStandardMaterial({ color: 0x161514, roughness: 0.6, normalMap: n, normalScale: new THREE.Vector2(0.7, 0.7) });
  });
}

/** Tela de parlante: trama fina */
export function grilleCloth(c1: number[], c2: number[], key: string) {
  return once('grille' + key, () => {
    const map = pxTex(Q.tex, Q.tex, (u, v) => {
      const a = Math.sin(u * Q.tex * 0.9) * Math.sin(v * Q.tex * 0.9);
      const thread = (a * 0.5 + 0.5) * 0.7 + fbm(u * 200, v * 200, 2) * 0.3;
      return mix(c2, c1, smooth(0.25, 0.8, thread));
    });
    return new THREE.MeshStandardMaterial({ map, roughness: 0.9, bumpMap: map, bumpScale: 0.6 });
  });
}

/** Reja de micrófono: malla de rombos (alpha) */
export function micMesh() {
  return once('micmesh', () => {
    const t = drawTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.2;
      const step = 16;
      for (let i = -h; i < w + h; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i, h); ctx.lineTo(i + h, 0); ctx.stroke();
      }
    }, false);
    t.repeat.set(3, 2);
    return new THREE.MeshStandardMaterial({ color: 0xd8d8dc, metalness: 1, roughness: 0.3, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide });
  });
}

/** Platillo: aros torneados concéntricos (en UV de lathe, v recorre el radio) */
export function cymbalMat() {
  return once('cymbal', () => {
    const rough = pxTex(64, 1024, (_u, v) => {
      const g = (Math.sin(v * 900) * 0.5 + 0.5) * 0.5 + vnoise(3, v * 400) * 0.5;
      const x = 70 + g * 90;
      return [x, x, x];
    }, false);
    const map = pxTex(64, 1024, (_u, v) => {
      const g = 0.85 + Math.sin(v * 900) * 0.08 + (vnoise(1, v * 60) - 0.5) * 0.25;
      return mix([150, 105, 45], [230, 186, 110], g - 0.5) as any;
    });
    return new THREE.MeshPhysicalMaterial({ map, color: 0xffffff, metalness: 1, roughness: 0.35, roughnessMap: rough, bumpMap: rough, bumpScale: 0.4, side: THREE.DoubleSide });
  });
}

/** Parche de tambor arenado (coated) */
export function drumHead() {
  return once('head', () => {
    const r = pxTex(512, 512, (u, v) => { const x = 150 + fbm(u * 80, v * 80, 3) * 100; return [x, x, x]; }, false);
    return new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 0.75, roughnessMap: r, bumpMap: r, bumpScale: 0.3 });
  });
}

/** Ladrillo/pintura negra mate de pared con algo de variación */
export function wallBlack() {
  return once('wallBlack', () => {
    const r = pxTex(512, 512, (u, v) => { const x = 160 + fbm(u * 20, v * 20, 4) * 80; return [x, x, x]; }, false);
    return new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.85, roughnessMap: r });
  });
}

/** Piso porcelanato símil madera, tablones grandes, con brillo irregular */
export function floorPlanks() {
  return once('floor', () => {
    const W = Q.tex * 2;
    const plankW = 1 / 5, plankL = 1 / 1.4;
    const info = (u: number, v: number) => {
      const col = Math.floor(u / plankW);
      const off = (col % 2) * plankL * 0.5 + (col * 0.37 % 1) * plankL;
      const row = Math.floor((v + off) / plankL);
      const lu = (u % plankW) / plankW, lv = (((v + off) % plankL) + plankL) % plankL / plankL;
      const edge = Math.min(lu, 1 - lu) * 6, edgeV = Math.min(lv, 1 - lv) * 20;
      return { id: col * 31 + row * 7, lu, lv, gap: Math.min(edge, edgeV) };
    };
    const map = pxTex(W, W, (u, v) => {
      const p = info(u, v);
      const tone = 0.9 + ((p.id * 0.618) % 1) * 0.18 + (fbm(u * 3, v * 3, 3) - 0.5) * 0.12;
      const n = fbm(p.lu * 2 + p.id, p.lv * 30, 4);
      const grain = Math.pow(Math.sin((p.lu * 9 + n * 3) * Math.PI) * 0.5 + 0.5, 4);
      let c = mix([62, 52, 44], [28, 23, 20], grain * 0.8 + fbm(p.lu * 40, p.lv * 4, 2) * 0.3);
      c = c.map((x) => x * tone) as any;
      return p.gap < 0.012 ? c.map((x) => x * 0.45) as any : c;
    });
    const rough = pxTex(Q.tex, Q.tex, (u, v) => {
      const p = info(u, v);
      const x = p.gap < 0.015 ? 230 : 60 + fbm(u * 6, v * 6, 4) * 120 + ((p.id * 0.31) % 1) * 25;
      return [x, x, x];
    }, false);
    const nrm = normalTex(Q.tex, Q.tex, (u, v) => (info(u, v).gap < 0.015 ? 0.3 : 1) - fbm(u * 50, v * 6, 3) * 0.12, 1.2);
    return new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 0.62, normalMap: nrm, envMapIntensity: 1.4 });
  });
}

/** Alfombra persa bajo la batería */
export function rugMat() {
  return once('rug', () => {
    const map = pxTex(Q.tex, Math.round(Q.tex * 0.7), (u, v) => {
      const bu = Math.min(u, 1 - u), bv = Math.min(v, 1 - v) * 0.7;
      const b = Math.min(bu, bv);
      const cx = u - 0.5, cy = (v - 0.5) * 0.7;
      const r = Math.hypot(cx * 1.2, cy * 1.6);
      const motif = Math.sin(Math.atan2(cy, cx) * 8 + r * 40) * Math.cos(r * 30);
      let c: number[];
      if (b < 0.02) c = [60, 18, 15];
      else if (b < 0.07) c = Math.sin(u * 160) * Math.sin(v * 110) > 0 ? [170, 120, 60] : [40, 30, 35];
      else if (b < 0.085) c = [190, 140, 70];
      else if (r < 0.14) c = motif > 0 ? [180, 130, 65] : [30, 25, 45];
      else c = motif > 0.3 ? [130, 35, 28] : motif < -0.5 ? [40, 30, 45] : [100, 26, 22];
      const f = (0.75 + fbm(u * 300, v * 300, 2) * 0.4) * 0.55;
      return c.map((x) => x * f) as any;
    });
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95, bumpMap: map, bumpScale: 0.5 });
  });
}

/** Jardín vertical: 4 capas de hojas (atrás oscuras = oclusión, adelante claras), con normal map de relieve
 *  y variación de color por mata. Color y altura se dibujan juntos para que el relieve coincida con las hojas. */
export function foliage() {
  return once('foliage', () => {
    const W = Q.tex;
    // color y altura se dibujan juntos (mismas hojas); dentro de drawTex para que el worker lo grabe: al reproducir
    // no se dibuja nada y el normal map también viene grabado (H no se usa)
    let H: Uint8ClampedArray | null = null;
    const map = drawTex(W, W, (c) => {
      const hgt = canvas2d(W, W), h = hgt.getContext('2d')!;
      c.fillStyle = '#050904'; c.fillRect(0, 0, W, W);
      h.fillStyle = '#000'; h.fillRect(0, 0, W, W);
      const k = W / 1024;
      for (let layer = 0; layer < 4; layer++) {
        const n = Math.round((W * W / 260) * (layer === 3 ? 0.6 : 1));
        const lift = 0.3 + layer * 0.22; // capas de adelante más claras (menos oclusión)
        for (let i = 0; i < n; i++) {
          const x = rand() * W, y = rand() * W, len = (7 + rand() * 9) * k, wid = len * (0.38 + rand() * 0.12);
          // matas: el tono varía suave por zona, no por hoja (si no, se lee como ruido)
          const zone = vnoise(x / W * 6, y / W * 6);
          const g = (70 + zone * 70 + rand() * 25) * lift;
          const ang = rand() * Math.PI * 2;
          for (const [ctx, fill, tip] of [[c, `rgb(${g * 0.42 | 0},${g | 0},${g * 0.28 | 0})`, `rgb(${g * 0.6 | 0},${Math.min(255, g * 1.35) | 0},${g * 0.4 | 0})`], [h, `rgb(${40 + layer * 50},0,0)`, `rgb(${70 + layer * 50},0,0)`]] as const) {
            ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
            // degradé base→punta: la base queda en sombra, la punta toma luz
            const gr = ctx.createLinearGradient(-len, 0, len, 0); gr.addColorStop(0, fill); gr.addColorStop(1, tip);
            ctx.fillStyle = gr;
            ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -wid, len, 0); ctx.quadraticCurveTo(0, wid, -len, 0); ctx.fill();
            ctx.restore();
          }
        }
      }
      H = h.getImageData(0, 0, W, W).data;
    });
    const normalMap = normalTex(W, W, (u, v) => H![(Math.floor(v * W) * W + Math.floor(u * W)) * 4] / 255, 3);
    for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(3, 2.5); t.needsUpdate = true; } // ~1,2 m por tile en la caja de 3,6 × 3 m
    return new THREE.MeshStandardMaterial({ map, roughness: 0.62, normalMap, normalScale: new THREE.Vector2(1.2, 1.2) });
  });
}
