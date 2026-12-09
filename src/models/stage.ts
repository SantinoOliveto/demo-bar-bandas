// El escenario completo del bar, interpretado de la foto de referencia (reference/fotobar.jpeg):
// tarima negra baja, piso símil madera, pared negra con pantalla circular,
// jardín vertical con letras, techo bajo con spots, batería bordó sobre alfombra, combos, guitarras en pie.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorPlanks, wallBlack, foliage, rugMat, M } from './materials';
import { pxTex, normalTex, fbm, rand, setSeed, smooth, canvas2d } from './tex';
import { buildGuitar, buildGuitarStand, rod } from './guitar';
import { buildAmp, buildMicStand, buildPedalboard, buildMixer, cable } from './gear';
import { buildDrumKit } from './drums';

export const STAGE_H = 0.42;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Planos de cámara del recorrido (posición, objetivo). Los usa el hero y el script de renders. */
export const SHOTS = {
  wide: { pos: V(0.2, 1.65, 6.2), look: V(0, 1.15, -1.6), fov: 38 },
  drums: { pos: V(0.95, 1.2, -0.15), look: V(0.12, 0.78, -2.35), fov: 36 },
  amps: { pos: V(-1.25, 1.02, -1.2), look: V(-1.95, 0.72, -2.85), fov: 34 },
  mic: { pos: V(0.42, 2.08, -0.28), look: V(-0.22, 1.93, -0.95), fov: 24 },
  lights: { pos: V(0.4, 1.35, 2.6), look: V(0, 2.75, 0.2), fov: 40 },
  // recorrido de la página (ver JOURNEY en config.ts)
  events: { pos: V(0, 1.15, 3.6), look: V(-0.15, 1.45, -2.2), fov: 40 },
  bar: { pos: V(2.6, 1.35, 1.8), look: V(1.1, 1.05, -2.6), fov: 44 },
  food: { pos: V(-2.3, 1.6, 2.6), look: V(-0.4, 1.1, -2.2), fov: 42 },
  agenda: { pos: V(0.9, 1.7, 1.6), look: V(-0.55, 1.9, -3.55), fov: 36 },
  menu: { pos: V(-1.0, 1.3, 4.2), look: V(0.5, 2.1, -1.0), fov: 50 },
  gallery: { pos: V(-0.6, 1.9, -0.3), look: V(-0.47, 1.56, -2.4), fov: 38 },
  quotes: { pos: V(-1.1, 1.35, 0.4), look: V(-2.38, 1.2, -1.3), fov: 36 },
  faq: { pos: V(2.5, 1.5, -0.4), look: V(3.4, 0.8, -1.6), fov: 42 },
  cta: { pos: V(0.6, 1.4, 4.8), look: V(0, 1.3, -2.0), fov: 36 },
  // cierre: la sala entera desde el fondo, un poco alta; el escenario queda debajo del logo (antes miraba al techo y
  // la escena se veía como un fondo plano)
  footer: { pos: V(-0.5, 1.95, 6.6), look: V(0.15, 1.0, -1.8), fov: 40 },
  // planos de detalle para la galería (render offline)
  gCymbal: { pos: V(-0.05, 1.95, -1.55), look: V(-0.47, 1.56, -2.4), fov: 26 },
  gSign: { pos: V(-0.2, 1.8, -1.2), look: V(-0.55, 1.95, -3.55), fov: 30 },
  gPedals: { pos: V(-1.65, 1.0, 0.0), look: V(-1.9, 0.45, -0.65), fov: 30 },
  gHead: { pos: V(-1.4, 1.1, 0.35), look: V(-2.4, 0.95, -1.35), fov: 31 },
  gMixer: { pos: V(2.75, 1.4, -0.85), look: V(3.4, 0.78, -1.6), fov: 32 },
  gKnobs: { pos: V(-1.45, 0.98, -2.15), look: V(-1.7, 0.86, -2.7), fov: 20 },
};
export type ShotKey = keyof typeof SHOTS;

/** Ambiente de luz de cada tramo del recorrido. beam: intensidad de los haces (1 = normal). cool: 0 ámbar → 1 luz blanca fría. */
export interface Mood { beam: number; cool: number; tint?: THREE.Color; tintK?: number; focus?: THREE.Vector3; focusK?: number; /** enfoque automático: pozo más ancho */ focusWide?: boolean }

export interface Effects { dust: number; cones: boolean; screenFps: number; /** desktop: halos en las lentes y conos más intensos (lo que antes daba el bloom) */ glow?: boolean; /** nivel bajo: conos sin ruido 3D (recompila: solo en la carga) */ cheap?: boolean }
export interface Venue {
  group: THREE.Group;
  setEffects: (e: Effects) => void;
  update: (t: number, aim: THREE.Vector2, mood?: Mood) => void;
  /** dónde cae el haz que sigue a la UI (para verificar en dev que apunta al botón) */
  focusTarget: THREE.Vector3;
}

// --------- Haces volumétricos simulados (cono aditivo con fresnel y ruido) ---------
const beamVS = /* glsl */`
varying vec3 vW; varying vec3 vN; varying float vY;
void main(){ vY = uv.y; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const beamFS = /* glsl */`
uniform vec3 uColor; uniform float uI; uniform float uT; uniform float uReach;
varying vec3 vW; varying vec3 vN; varying float vY;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p); vec3 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  vec3 v = normalize(cameraPosition - vW);
  // falloff suave hacia el borde del cono (sin silueta dura) y a lo largo del haz
  float edge = smoothstep(0.0, 1.0, pow(abs(dot(normalize(vN), v)), 3.0));
  // clamp: con MSAA el uv se extrapola fuera del triángulo y pow(negativo) da NaN (el bloom lo esparce a toda la imagen)
  float y = clamp(vY, 0.0, 1.0);
  // uReach = 1 (enfoque automático): el haz se ve entero hasta el pozo, en vez de apagarse a mitad de camino
  float along = mix(pow(y, 1.2) * smoothstep(0.0, 0.45, y), smoothstep(0.0, 0.1, y) * (0.3 + 0.7 * y * y), uReach);
#ifdef CHEAP
  // nivel bajo: un degradé que respira apenas, con el mismo brillo medio que el humo (sin ruido 3D: 16 hashes por
  // píxel en un cono que cubre media pantalla)
  float smoke = 0.7 + 0.16 * sin(vW.y * 2.1 + vW.x * 1.3 + uT * 0.35);
#else
  // humo: dos octavas que se mueven a distinta velocidad, con huecos
  float s1 = n3(vW * 1.6 + vec3(0., uT*0.12, uT*0.05));
  float s2 = n3(vW * 4.1 - vec3(uT*0.09, uT*0.04, 0.));
  float smoke = 0.35 + 0.9 * s1 * (0.55 + 0.45 * s2);
#endif
  // se apaga cerca de la cámara para que no queme el plano cuando la cámara entra al cono
  float near = smoothstep(0.6, 2.4, distance(cameraPosition, vW));
  float a = uI * edge * along * smoke * near;
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

const dustVS = /* glsl */`
uniform float uT; uniform float uSize; uniform vec3 uO[3]; uniform vec3 uD[3]; uniform float uCos;
attribute float aSeed; varying float vL;
void main(){
  vec3 p = position;
  p.x += sin(uT*0.13 + aSeed*30.) * 0.18; p.y += sin(uT*0.09 + aSeed*12.) * 0.25; p.z += cos(uT*0.11 + aSeed*20.)*0.18;
  float l = 0.05;
  for(int i=0;i<3;i++){ float c = dot(normalize(p-uO[i]), uD[i]); l += smoothstep(uCos, uCos+0.04, c) * 1.0; }
  vL = l * (0.4 + 0.6*fract(aSeed*7.13));
  vec4 mv = modelViewMatrix * vec4(p,1.);
  gl_PointSize = min(5.0, uSize * (0.6 + fract(aSeed*3.7)) / -mv.z);
  vL *= smoothstep(0.4, 1.6, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const dustFS = /* glsl */`
varying float vL;
void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(vec3(1.0,0.78,0.5)*a*vL*0.9, 1.0); }`;

export function buildVenue(opts: { lite?: boolean; logo?: THREE.Texture; beams?: boolean } = {}): Venue {
  setSeed(3);
  const lite = !!opts.lite;
  const g = new THREE.Group();
  const add = <T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; g.add(o); return o; };

  // ---- Sala ----
  const floorMat = floorPlanks();
  [floorMat.map, floorMat.roughnessMap, floorMat.normalMap].forEach((t) => t!.repeat.set(4, 4));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.z = 1; floor.receiveShadow = true; g.add(floor);
  const wall = wallBlack();
  const backL = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.2), wall); add(backL, -1.4, 1.6, -3.6);
  const sideL = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.2), wall); sideL.rotation.y = Math.PI / 2; add(sideL, -3.7, 1.6, 1.4); sideL.rotation.y = Math.PI / 2;
  const sideR = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.2), wall); add(sideR, 4.6, 1.6, 1.4); sideR.rotation.y = -Math.PI / 2;
  // jardín vertical
  const garden = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.0, 0.12, 1, 1, 1), foliage());
  add(garden, 2.8, 1.55, -3.45);
  // techo
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.05, 1); g.add(ceil);
  const downMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.35, 1.0) });
  [[-1.5, -1], [0.5, -1.4], [2.4, -1.2], [-0.6, 1.2], [1.8, 1.4], [3.6, 0]].forEach(([x, z]) => {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), downMat); d.rotation.x = Math.PI / 2; d.position.set(x, 3.04, z); g.add(d);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 20), M.chrome()); r.rotation.x = Math.PI / 2; r.position.set(x, 3.04, z); g.add(r);
  });

  // ---- Tarima ----
  const scuff = pxTex(1024, 512, (u, v) => { const x = 120 + fbm(u * 30, v * 15, 5) * 90 + (rand() < 0.003 ? 60 : 0); return [x, x, x]; }, false);
  const stageMat = new THREE.MeshStandardMaterial({ color: 0x0f0e0d, roughness: 1, roughnessMap: scuff, metalness: 0 });
  const riser = new THREE.Mesh(new RoundedBoxGeometry(6.6, STAGE_H, 3.4, 2, 0.01), stageMat);
  riser.receiveShadow = true; riser.castShadow = true; add(riser, -0.2, STAGE_H / 2, -1.95);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0x2b2620, metalness: 0.6, roughness: 0.4 }));
  add(nose, -0.2, STAGE_H - 0.01, -0.25);
  // frente de la tarima: fenólico pintado negro satinado, paneles de 1,22 m con junta, roces y base gastada
  const PW = 6.6 / 1.22, fh = (u: number, v: number) => { const j = Math.abs(((u * PW) % 1) - 0.5) > 0.497 ? 0 : 1; return j * (1 - fbm(u * 60, v * 4, 3) * 0.08); };
  const front = new THREE.Mesh(new THREE.PlaneGeometry(6.6, STAGE_H), new THREE.MeshStandardMaterial({
    map: pxTex(2048, 128, (u, v) => { const wear = smooth(0.75, 1, v) * fbm(u * 80, v * 9, 3) * 50 + (fbm(u * 200, v * 20, 2) > 0.72 ? 18 : 0); const x = (14 + wear) * fh(u, v) + 4; return [x, x * 0.95, x * 0.9]; }),
    roughnessMap: pxTex(1024, 64, (u, v) => { const x = 120 + fbm(u * 40, v * 6, 4) * 110; return [x, x, x]; }, false),
    normalMap: normalTex(2048, 128, fh, 6), roughness: 1, metalness: 0,
  }));
  front.receiveShadow = true; add(front, -0.2, STAGE_H / 2, -0.25 + 0.002);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.7), rugMat());
  rug.rotation.x = -Math.PI / 2; rug.receiveShadow = true; add(rug, 0.15, STAGE_H + 0.003, -2.3); rug.rotation.z = 0.04;

  // ---- Pantalla circular del fondo (misma forma y lugar que el cartel de la foto), sin aro luminoso ----
  // bisel fino oscuro, vidrio con clearcoat (refleja el entorno) y una imagen emisiva tenue que se redibuja a 15–20 fps
  const screen = new THREE.Group(); add(screen, -0.55, 1.95, -3.57);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.625, 0.625, 0.045, 128, 1), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, metalness: 0.6, roughness: 0.5 }));
  body.rotation.x = Math.PI / 2; body.position.z = -0.005; screen.add(body);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.618, 0.007, 16, 160), new THREE.MeshStandardMaterial({ color: 0x1a1918, metalness: 0.85, roughness: 0.32 }));
  bezel.position.z = 0.018; screen.add(bezel);
  const scr = screenContent(lite ? 200 : 384);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.611, 128), new THREE.MeshPhysicalMaterial({
    color: 0x030303, roughness: 0.5, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.22, envMapIntensity: 0.3, emissive: 0xffffff, emissiveMap: scr.tex, emissiveIntensity: 1.25,
  }));
  glass.position.z = 0.019; glass.userData.dynamic = true; screen.add(glass);
  // resplandor cálido que la imagen tira sobre la pared, la batería y la tarima
  const signLight = new THREE.PointLight(0xffb070, 1.1, 3.8, 2); signLight.position.set(-0.55, 1.15, -3.0); g.add(signLight);
  let SCREEN_FPS = lite ? 15 : 20, scrLast = -1;

  // Luminaria del jardín (tubo cálido). Cálido y no blanco quemado: cortado contra el borde se leía como una línea de UI
  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.7) }));
  add(tube, 3.2, 2.05, -3.2);
  const wash = new THREE.SpotLight(0xffc070, 18, 4, 0.9, 0.8, 2); wash.position.set(3.2, 2.0, -3.0); wash.target.position.set(3.0, 0.8, -3.4); g.add(wash, wash.target);

  // ---- Backline ----
  const kit = buildDrumKit(opts.logo && headTexture(opts.logo, lite)); add(kit, 0.15, STAGE_H, -2.45);
  add(buildAmp('gold'), -1.75, STAGE_H, -2.95, 0.22);
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.36, 0.38, 2, 0.01), new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.7 }));
  box.castShadow = box.receiveShadow = true; add(box, -2.85, STAGE_H + 0.18, -2.7, 0.3);
  add(buildAmp('silver', 0.52, 0.42, 0.25), -2.85, STAGE_H + 0.36, -2.7, 0.3);
  add(buildAmp('silver', 0.5, 0.44, 0.25), 1.35, STAGE_H, -3.05, -0.25);

  // guitarras en pie
  const guitarOn = (kind: 'burst' | 'black' | 'acoustic', x: number, z: number, ry: number) => {
    const st = buildGuitarStand(); add(st, x, STAGE_H, z, ry);
    const gt = buildGuitar(kind);
    gt.position.set(0, 0.06 - (gt.userData.bottom as number) - 0.0, 0.17);
    gt.rotation.x = -0.2;
    st.add(gt);
  };
  guitarOn('burst', -2.4, -1.35, 0.35);
  guitarOn('acoustic', -0.85, -2.05, 0.2);
  guitarOn('black', 1.1, -2.55, -0.35);

  // pies de micrófono
  const stands = [
    { x: -0.2, z: -0.88, h: 1.52, ry: 0.05 },
    { x: -1.65, z: -1.0, h: 1.45, ry: 0.3 },
    { x: 1.3, z: -1.1, h: 1.48, ry: -0.3 },
  ];
  stands.forEach((s, i) => {
    const ms = buildMicStand(s.h, -0.45);
    add(ms, s.x, STAGE_H, s.z, s.ry);
    // cable del mic bajando por el pie y serpenteando hacia atrás
    const tip = ms.localToWorld((ms.userData.tip as THREE.Vector3).clone().add(V(0, -0.18, 0)));
    const base = V(s.x + 0.05, STAGE_H + 0.005, s.z + 0.05);
    const pts = [tip, V(s.x + 0.03, STAGE_H + s.h * 0.6, s.z + 0.02), V(s.x + 0.06, STAGE_H + 0.35, s.z + 0.03), base];
    for (let k = 1; k <= 5; k++) pts.push(V(s.x + Math.sin(k * 1.3 + i) * 0.35 + k * 0.08 * (i - 1), STAGE_H + 0.006, s.z - k * 0.4));
    g.add(cable(pts, 0.0038, 200));
  });
  add(buildPedalboard(), -1.85, STAGE_H, -0.62, 0.15);
  // cables sueltos por la tarima
  for (let i = 0; i < 6; i++) {
    const x0 = -2.8 + i * 0.9;
    const pts = [];
    for (let k = 0; k < 6; k++) pts.push(V(x0 + Math.sin(k * 1.7 + i * 3) * 0.3, STAGE_H + 0.005, -0.45 - k * 0.5));
    g.add(cable(pts, 0.0032, 120));
  }

  // consola fuera de la tarima
  add(buildMixer(), 3.45, 0, -1.6, -0.6);

  // ---- Barra de luces frontal con PAR ----
  const pipe = rod(V(-3.2, 2.82, 0.35), V(3.2, 2.82, 0.35), 0.024, M.blackMetal(), 16);
  g.add(pipe);
  [-2.6, 2.6].forEach((x) => g.add(rod(V(x, 2.82, 0.35), V(x, 3.05, 0.35), 0.012, M.blackMetal())));
  const parDefs = [
    { x: -1.9, color: 0xffa648, target: V(-1.6, STAGE_H, -1.4), i: 140 },
    { x: -0.25, color: 0xffb860, target: V(-0.2, STAGE_H, -1.1), i: 160 },
    { x: 1.2, color: 0xff4a24, target: V(0.6, STAGE_H, -2.0), i: 120 },
    { x: 2.5, color: 0xff9a40, target: V(1.6, STAGE_H, -1.6), i: 110 },
  ];
  const beams: { cone: THREE.Mesh; light: THREE.SpotLight; base: THREE.Vector3; can: THREE.Object3D; len: number; halo: THREE.Sprite }[] = [];
  const parGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.26, 24, 1, true);
  const beamMat = (c: number, k: number) => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(c) }, uI: { value: k }, uT: { value: 0 }, uReach: { value: 0 } },
    vertexShader: beamVS, fragmentShader: beamFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const ANGLE = 0.3;
  let showCones = opts.beams !== false && !lite, coneGain = 1;
  const haloMap = haloTexture();
  parDefs.forEach((p, idx) => {
    const can = new THREE.Group(); can.position.set(p.x, 2.68, 0.35); can.userData.dynamic = true; g.add(can);
    const body = new THREE.Mesh(parGeo, new THREE.MeshStandardMaterial({ color: 0x0b0b0b, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
    body.rotation.x = -Math.PI / 2; can.add(body);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(3) }));
    lens.position.z = -0.13; lens.rotation.y = Math.PI; can.add(lens);
    // halo de la lente (lo que antes hacía el bloom): un sprite aditivo, barato
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap, color: p.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
    halo.position.z = -0.16; halo.scale.setScalar(0.62); halo.visible = false; halo.renderOrder = 11; can.add(halo);
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.008, 6, 20, Math.PI), M.blackMetal()); yoke.rotation.z = Math.PI; can.add(yoke);
    const light = new THREE.SpotLight(p.color, p.i, 9, ANGLE, 0.55, 2);
    light.userData.base = { color: new THREE.Color(p.color), i: p.i };
    light.position.set(p.x, 2.66, 0.35);
    light.castShadow = !lite && idx < 2;
    light.shadow.mapSize.set(2048, 2048); light.shadow.bias = -0.0003; light.shadow.normalBias = 0.02; light.shadow.radius = 6;
    light.target.position.copy(p.target);
    g.add(light, light.target);
    const len = light.position.distanceTo(p.target) * 1.02;
    const coneGeo = new THREE.ConeGeometry(Math.tan(ANGLE) * len * 0.92, len, 48, 1, true);
    coneGeo.translate(0, -len / 2, 0);
    const cone = new THREE.Mesh(coneGeo, beamMat(p.color, idx === 2 ? 0.3 : 0.24));
    cone.position.copy(light.position); cone.userData.dynamic = true; cone.scale.setScalar(1.12); cone.visible = showCones; cone.renderOrder = 10;
    g.add(cone);
    beams.push({ cone, light, base: p.target.clone(), can, len, halo });
  });
  // contraluz detrás de la batería y acento rojo sobre el piso (como en la foto)
  const back = new THREE.SpotLight(0xff8a30, 40, 7, 0.7, 0.6, 2); back.position.set(0.2, 3.0, -3.3); back.target.position.set(0.2, 0.4, -1.2); g.add(back, back.target);
  const red = new THREE.SpotLight(0xff2a14, 35, 8, 0.6, 0.9, 2); red.position.set(2.2, 3.0, 2.5); red.target.position.set(1.6, 0, -0.2); g.add(red, red.target);
  g.add(new THREE.HemisphereLight(0x3a2a1e, 0x0a0705, 0.35));

  // ---- Polvo en el aire ----
  const N = lite ? 400 : 1800;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = -3 + rand() * 6; pos[i * 3 + 1] = 0.5 + rand() * 2.4; pos[i * 3 + 2] = -3.2 + rand() * 4.2; seed[i] = rand(); }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uSize: { value: 14 }, uO: { value: beams.slice(0, 3).map((b) => b.light.position.clone()) }, uD: { value: [V(0, -1, 0), V(0, -1, 0), V(0, -1, 0)] }, uCos: { value: Math.cos(ANGLE) } },
    vertexShader: dustVS, fragmentShader: dustFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dGeo, dustMat); dust.frustumCulled = false; g.add(dust);

  const FOCUS_BEAM = 1;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshBasicMaterial({ alphaMap: poolTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }));
  pool.rotation.x = -Math.PI / 2; pool.visible = false; pool.renderOrder = 2; pool.userData.dynamic = true; g.add(pool);
  const tmp = new THREE.Vector3(), down = V(0, -1, 0), COOL = new THREE.Color(0.75, 0.85, 1.1), col = new THREE.Color();
  const update = (t: number, aim: THREE.Vector2, mood: Mood = { beam: 1, cool: 0 }) => {
    for (let i = 0; i < beams.length; i++) { // for y no forEach: corre en cada frame, sin crear una función por vez
      const b = beams[i];
      // color e intensidad según el tramo del recorrido (y el evento abierto en la agenda)
      const base = b.light.userData.base as { color: THREE.Color; i: number };
      col.copy(base.color).lerp(COOL, mood.cool);
      if (mood.tint && mood.tintK) col.lerp(mood.tint, mood.tintK);
      b.light.color.copy(col); b.light.intensity = base.i * mood.beam;
      // enfoque automático: los otros haces bajan (el rojo, más) para no competir con el que va a los botones
      const calm = mood.focusWide && i !== FOCUS_BEAM ? 1 - (i === 2 ? 0.8 : 0.45) * (mood.focusK ?? 0) : 1;
      b.light.intensity *= calm;
      const u = (b.cone.material as THREE.ShaderMaterial).uniforms;
      u.uColor.value.copy(col); u.uI.value = (i === 2 ? 0.3 : 0.24) * mood.beam * calm * coneGain;
      b.halo.material.color.copy(col); b.halo.material.opacity = 0.55 * Math.min(1, mood.beam) * calm;
      const k = i % 2 ? -1 : 1;
      b.light.target.position.set(b.base.x + aim.x * 0.9 * k * (i === 1 ? -1 : 1), b.base.y, b.base.z + aim.y * 0.6);
      // el haz central sigue al control activo de la UI (stageLight): mismo target, interpolado afuera
      const fk = i === FOCUS_BEAM && mood.focus ? mood.focusK ?? 0 : 0;
      if (fk > 0.001) { b.light.target.position.lerp(mood.focus!, fk); b.light.intensity *= 1 + fk * 0.9; u.uI.value *= 1 + fk * 1.2; }
      // enfoque automático (touch): abre el haz para que el pozo cubra el bloque de botones
      if (i === FOCUS_BEAM) { const wide = 1 + (mood.focusWide ? 0.12 * fk : 0); b.light.angle = ANGLE * wide; b.cone.scale.x = b.cone.scale.z = 1.12 * wide; }
      // en mobile (sin conos) solo se dibuja el cono de este haz, y solo mientras sigue a un control
      if (i === FOCUS_BEAM && !showCones) { b.cone.visible = fk > 0.01; u.uI.value = (mood.focusWide ? 0.7 : 0.75) * fk; }
      if (i === FOCUS_BEAM) {
        u.uReach.value = mood.focusWide ? fk : 0;
        // pozo de luz en el piso, del tamaño de la huella del haz
        const on = mood.focusWide ? fk : 0;
        pool.visible = on > 0.01;
        if (pool.visible) {
          pool.position.set(b.light.target.position.x, b.light.target.position.y + 0.004, b.light.target.position.z);
          // un poco menor que la huella real: centrado en el botón, sin subir hasta el título
          pool.scale.setScalar(Math.min(1.6, Math.tan(b.light.angle) * b.light.position.distanceTo(b.light.target.position) * 1.4));
          (pool.material as THREE.MeshBasicMaterial).opacity = 0.5 * on;
          (pool.material as THREE.MeshBasicMaterial).color.copy(col);
        }
      }
      // el cono se estira hasta el punto donde cae la luz (el piso puede quedar más lejos que su largo original)
      if (i === FOCUS_BEAM) b.cone.scale.y = 1.12 * (1 + fk * (Math.min(2.6, Math.max(1, b.light.position.distanceTo(b.light.target.position) / b.len)) - 1));
      b.light.target.updateMatrixWorld();
      tmp.copy(b.light.target.position).sub(b.light.position).normalize();
      b.cone.quaternion.setFromUnitVectors(down, tmp);
      b.can.lookAt(b.light.target.position);
      if (i < 3) (dustMat.uniforms.uD.value as THREE.Vector3[])[i].copy(tmp);
      (b.cone.material as THREE.ShaderMaterial).uniforms.uT.value = t;
    }
    dustMat.uniforms.uT.value = t;
    red.intensity = 35 * (mood.focusWide ? 1 - 0.8 * (mood.focusK ?? 0) : 1); // acento rojo del piso
    if (t - scrLast >= 1 / SCREEN_FPS) { scrLast = t; signLight.intensity = 1.1 * scr.draw(t); }
  };
  // sombras de contacto (oclusión barata) bajo lo que apoya en la tarima y en el piso
  const blob = blobTexture();
  // se juntan en una malla por opacidad (5 draw calls en vez de 14): son transparentes y mergeStatic no las fusiona
  const byOpacity = new Map<number, THREE.BufferGeometry[]>();
  const contact = (x: number, y: number, z: number, w: number, d: number, o: number, ry = 0) => {
    const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(ry).translate(x, y + 0.002, z);
    byOpacity.set(o, [...(byOpacity.get(o) ?? []), geo]);
  };
  const T = STAGE_H;
  contact(0.15, T, -2.45, 2.1, 1.7, 0.55);           // batería
  contact(-1.75, T, -2.95, 0.95, 0.6, 0.7, 0.22);    // combo dorado
  contact(-2.85, T, -2.7, 0.85, 0.65, 0.7, 0.3);     // caja + combo
  contact(1.35, T, -3.05, 0.8, 0.55, 0.7, -0.25);    // combo derecho
  contact(-1.85, T, -0.62, 0.9, 0.55, 0.5, 0.15);    // pedalera
  [[-2.4, -1.35], [-0.85, -2.05], [1.1, -2.55], [-0.2, -0.88], [-1.65, -1.0], [1.3, -1.1]].forEach(([x, z]) => contact(x, T, z, 0.55, 0.55, 0.55)); // pies
  contact(3.45, 0, -1.6, 1.3, 1.0, 0.6, -0.6);       // consola
  contact(-0.2, 0, -0.18, 6.9, 0.5, 0.45);           // borde de la tarima sobre el piso
  for (const [o, geos] of byOpacity) {
    const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: blob, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.renderOrder = 1; g.add(m);
  }

  /** niveles de calidad (scene/quality.ts): bajan efectos en vivo, sin reconstruir nada ni tocar los modelos */
  const setEffects = (e: Effects) => {
    dGeo.setDrawRange(0, Math.round(N * e.dust));
    showCones = e.cones && opts.beams !== false;
    beams.forEach((b, i) => { if (i !== FOCUS_BEAM) b.cone.visible = showCones; });
    SCREEN_FPS = e.screenFps;
    coneGain = e.glow ? 1.45 : 1;
    beams.forEach((b) => (b.halo.visible = !!e.glow));
    for (const b of beams) {
      const m = b.cone.material as THREE.ShaderMaterial;
      if (!!m.defines.CHEAP === !!e.cheap) continue;
      if (e.cheap) m.defines.CHEAP = 1; else delete m.defines.CHEAP;
      m.needsUpdate = true;
    }
  };

  update(0, new THREE.Vector2());
  return { group: g, update, setEffects, focusTarget: beams[FOCUS_BEAM].light.target.position };
}

/** Halo radial para las lentes: caída suave sin borde */
function haloTexture() {
  const c = canvas2d(); c.width = c.height = 128;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.45, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Contenido en reposo de la pantalla: ondas de audio concéntricas y polvo de luz, ámbar sobre negro, sin texto.
 *  El borde se funde a negro para que no se lea como un aro. draw(t) redibuja y devuelve el brillo relativo (~1). */
function screenContent(S: number) {
  const c = canvas2d(); c.width = c.height = S;
  // canvas 2D por software: uno acelerado obliga a sincronizar la GPU en cada subida de la textura (20 veces por
  // segundo), y en una GPU integrada eso era un frame largo de cada tres
  const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const P = Array.from({ length: 70 }, () => [rand() * Math.PI * 2, 0.08 + rand() * 0.38, 0.4 + rand(), rand()]);
  const m = S / 2;
  // lo fijo se arma una sola vez (se redibuja 8–20 veces por segundo: nada de degradados ni colores nuevos por vez;
  // la transparencia va en globalAlpha, que da lo mismo que el alfa del color)
  const RING = Array.from({ length: 6 }, (_, i) => `rgb(255,${150 + i * 8},70)`);
  const gl = ctx.createLinearGradient(S * 0.1, 0, S * 0.6, S * 0.7);
  gl.addColorStop(0, 'rgba(255,240,220,0)'); gl.addColorStop(0.45, 'rgba(255,240,220,.035)'); gl.addColorStop(0.6, 'rgba(255,240,220,0)');
  const vg = ctx.createRadialGradient(m, m, m * 0.6, m, m, m);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.92)');
  const draw = (t: number) => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    const breathe = 0.85 + Math.sin(t * 0.45) * 0.15;
    const bg = ctx.createRadialGradient(m, m * 1.08, 0, m, m, m);
    bg.addColorStop(0, `rgba(120,62,18,${0.55 * breathe})`); bg.addColorStop(0.55, 'rgba(40,18,6,.5)'); bg.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'lighter';
    // ondas: anillos que se expanden despacio, deformados por una señal tipo audio
    for (let i = 0; i < 6; i++) {
      const ph = (t * 0.06 + i / 6) % 1, r0 = (0.12 + ph * 0.78) * m;
      const a = Math.sin(ph * Math.PI) * 0.22;
      ctx.strokeStyle = RING[i]; ctx.globalAlpha = a; ctx.lineWidth = S / 260;
      ctx.beginPath();
      for (let k = 0; k <= 96; k++) {
        const th = (k / 96) * Math.PI * 2;
        const r = r0 + Math.sin(th * 7 + t * 1.3 + i) * 0.012 * m + Math.sin(th * 13 - t * 0.9) * 0.006 * m;
        k ? ctx.lineTo(m + Math.cos(th) * r, m + Math.sin(th) * r) : ctx.moveTo(m + Math.cos(th) * r, m + Math.sin(th) * r);
      }
      ctx.stroke();
    }
    // polvo de luz que deriva lento
    ctx.fillStyle = 'rgb(255,190,110)';
    for (const [a0, r, sp, s] of P) {
      const a = a0 + t * 0.03 * sp, rr = (r + Math.sin(t * 0.2 * sp + s * 9) * 0.03) * S;
      ctx.globalAlpha = 0.18 + 0.2 * Math.sin(t * sp + s * 20) ** 2;
      ctx.beginPath(); ctx.arc(m + Math.cos(a) * rr, m + Math.sin(a) * rr, S / 300 * (1 + s), 0, Math.PI * 2); ctx.fill();
    }
    // reflejo suave del vidrio (fijo) y viñeta que apaga el borde
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = gl; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = vg; ctx.fillRect(0, 0, S, S);
    tex.needsUpdate = true;
    return breathe;
  };
  draw(0);
  return { tex, draw };
}

/** Pozo de luz: caída cuadrática sin escalones (el blob de contacto deja un anillo visible) */
function poolTexture() {
  const c = canvas2d(); c.width = c.height = 128;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const d = Math.min(1, Math.hypot(x - 63.5, y - 63.5) / 64), v = Math.round(255 * (1 - d * d) ** 2);
    img.data.set([v, v, v, 255], (y * 128 + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Degradé radial suave para las sombras de contacto */
function blobTexture() {
  const c = canvas2d(); c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#aaa'); gr.addColorStop(1, '#000');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** Parche frontal del bombo: negro con el logo encima */
function headTexture(logo: THREE.Texture, lite: boolean) {
  // 2048 en desktop: el plano de la batería se acerca mucho al parche
  const S = lite ? 1024 : 2048, k = S / 1024;
  const c = canvas2d(); c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c0b0a'; ctx.fillRect(0, 0, S, S);
  ctx.imageSmoothingQuality = 'high';
  const img = logo.image as HTMLImageElement;
  // centrado exacto en (0.5, 0.5) y al 64 % del diámetro, con la proporción del archivo original.
  // Así las esquinas del logo quedan adentro del aro dorado y el hoop no lo tapa desde los costados.
  const w = S * 0.64, h = w * img.height / img.width;
  ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  ctx.strokeStyle = 'rgba(214,168,90,.8)'; ctx.lineWidth = 10 * k; ctx.beginPath(); ctx.arc(S / 2, S / 2, 0.44 * S, 0, Math.PI * 2); ctx.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; // three lo limita al máximo del equipo
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
