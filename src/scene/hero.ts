// Escenario 3D en vivo: un solo canvas fijo detrás de toda la página. La cámara sigue el recorrido
// por pasos (scene/path.ts). Renderiza en el hilo de la página (probado: un render en un Worker con OffscreenCanvas
// arrastraba los fps de la UI en Chrome). Lo pesado del arranque, generar los píxeles de las texturas, se hace en
// un Worker (texBake.worker.ts) y acá solo se reproduce. createHero no usa window ni document.
import * as THREE from 'three';
import { setQuality, floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh } from '../models/materials';
import { buildVenue, SHOTS } from '../models/stage';
import { sample, lerp, type StageState } from './path';
import { setupRenderer } from './post';
import { mergeStatic } from '../models/merge';
import { tierSettings, detectTier, lower, type Tier } from './quality';
import { cheapen, finish } from './cheap';
import { texReplay } from '../models/tex';
import { bake, type Baked } from './bake';

export interface HeroOpts {
  lite: boolean;
  /** query string (?quality=, y en dev ?fixdpr, ?noshadow, ?nobeams, ?lite) */
  query: string;
  dpr: number; w: number; h: number;
  /** logo del parche del bombo y lo hecho en el Worker (texturas y geometría fusionada; si no llega, se calcula acá).
   *  Promesa: el renderer y el contexto WebGL se crean mientras llegan */
  inputs: Promise<{ logo: CanvasImageSource & { width: number; height: number }; baked: Baked | null }>;
  /** la pestaña está oculta (no se mide ni se renderiza) */
  hidden: () => boolean;
  /** navigator.deviceMemory y hardwareConcurrency, para elegir el nivel sin medir (quality.ts) */
  mem?: number; cores?: number;
  /** alto del header en px CSS (--nav-h): el degradado de arriba, en el shader del nivel bajo */
  nav?: number;
  /** el loader tapa la página: el armado va en tandas de ~40 ms. Si no (entró con la imagen de respaldo), espera a
   *  que el navegador esté libre entre tarea y tarea, como antes */
  covered?: () => boolean;
  /** dev: dónde cae el haz, nivel, DPR… (los tests lo leen en window.__debug) */
  onDebug?: (d: Record<string, unknown>) => void;
  /** avance real del armado (0..1): texturas, compilación, subida a la GPU y frames estables */
  onProgress?: (p: number) => void;
  /** performance.now() límite: si el calentamiento no terminó, entra igual con el nivel más bajo */
  deadline?: number;
}

const raf: (f: () => void) => void = typeof requestAnimationFrame === 'function' ? (f) => requestAnimationFrame(f) : (f) => setTimeout(f, 16);

export async function createHero(canvas: HTMLCanvasElement | OffscreenCanvas, state: StageState, o: HeroOpts) {
  const { lite } = o;
  const q = new URLSearchParams(o.query);
  const dev = import.meta.env.DEV ? o.query : '';
  const fixDpr = dev.includes('fixdpr'); // dev: DPR fijo (capturas en headless, donde el fps no es real)
  // mismos segmentos y texturas en todos los niveles; mobile con texturas de 512 (los niveles no las tocan)
  setQuality(lite ? 512 : 1024, 1);
  // MSAA del canvas: en una Mali (GPU por tiles) cuesta casi nada y evita un pase de antialiasing aparte
  const renderer = new THREE.WebGLRenderer({ canvas: canvas as HTMLCanvasElement, antialias: true, powerPreference: 'high-performance' });
  // nivel inicial sin medir nada: por la GPU, la memoria y los núcleos (quality.ts), o el forzado con ?quality=.
  // El calentamiento detrás del loader lo confirma; después de entrar ya no se recompila nada
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const forced = q.get('quality');
  let w = o.w, h = o.h, deviceDpr = o.dpr;
  let tier: Tier = detectTier({ gpu, mem: o.mem, cores: o.cores, lite }, forced), Q = tierSettings(tier, lite, deviceDpr), dpr = Q.maxDpr;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070504);
  scene.fog = new THREE.FogExp2(0x0d0806, 0.05);
  setupRenderer(renderer, scene, 0.12, !Q.cheap); // el nivel bajo no usa environment map: ni se genera
  renderer.shadowMap.autoUpdate = false; // ver needsUpdate en el loop
  renderer.toneMappingExposure = 1.05;
  const mark = (k: string) => performance.mark('hero:' + k); // también en producción: las lee scripts/perf.mjs
  mark('renderer');

  // pausa entre tareas del armado. Con el loader arriba: tandas de ~40 ms (nadie ve la página; antes cada pausa
  // esperaba un requestIdleCallback y solo esas esperas sumaban ~0,5 s). Sin loader: espera a que el navegador esté
  // libre y a que no haya un cambio de paso en curso (lo que quede de trabajo pesado nunca cae en medio de un swipe)
  const idle = (): Promise<void> => new Promise((r) => {
    const ric = (globalThis as { requestIdleCallback?: (f: () => void, o: object) => void }).requestIdleCallback;
    const go = () => (state.blend < 1 ? setTimeout(go, 120) : r());
    if (ric) ric(go, { timeout: 600 }); else setTimeout(go, 16);
  });
  let sliceT = performance.now();
  const tick = async () => {
    if (!o.covered?.()) return idle();
    if (performance.now() - sliceT < 40) return;
    await new Promise((r) => setTimeout(r, 0));
    sliceT = performance.now();
  };
  const prog = (p: number) => o.onProgress?.(p);
  const late = () => o.deadline !== undefined && performance.now() > o.deadline;
  const { logo: logoImg, baked } = await o.inputs;
  const logo = new THREE.Texture(logoImg as unknown as HTMLImageElement);
  mark('start');
  // mismo orden que texBake.worker.ts (PRELOAD): las texturas se reproducen en ese orden
  texReplay(baked?.list ?? null);
  const makers = [floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh];
  for (let i = 0; i < makers.length; i++) { makers[i](); prog(0.2 + 0.15 * (i + 1) / makers.length); await tick(); }
  mark('textures');
  const venue = buildVenue({ lite: lite || dev.includes('lite'), logo, beams: !dev.includes('nobeams') });
  texReplay(null);
  mark('venue');
  prog(0.4);
  await tick();
  await mergeStatic(venue.group, tick, baked?.merged);
  mark('merge');
  prog(0.5);
  await tick();
  scene.add(venue.group);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  let firstMs = 0; // mediana de ms por frame medida en el calentamiento
  let cheapened = false;
  /** 30 fps fijos y parejos (también en las transiciones) cuando el equipo no sostiene 60: mejor eso que 40 a 55
   *  con tirones. Se decide en la carga o en vivo, y no vuelve atrás (sin oscilar) */
  let lock30 = false;
  let sized = '';
  const resize = () => {
    // solo si cambió algo: volver a asignar el tamaño del canvas (aunque sea el mismo) reasigna su buffer, y con la
    // página a la vista eso era un tirón de cientos de ms (applyTier lo llamaba en cada cambio de nivel)
    if (sized === (sized = `${w}x${h}@${dpr}`)) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.getDrawingBufferSize(finish.uRes.value); finish.uDpr.value = dpr; finish.uNav.value = o.nav ?? 68;
  };
  /** aplica un nivel: efectos en vivo; sombras solo si cambian (recompilan materiales). Con live, ya con la página a
   *  la vista, solo baja efectos baratos: las sombras y la resolución quedan como se decidieron en la carga */
  const applyTier = (t: Tier, live = false) => {
    tier = t; Q = tierSettings(t, lite, deviceDpr);
    if (live) Q = { ...Q, shadows: renderer.shadowMap.enabled };
    const shadows = Q.shadows && !dev.includes('noshadow');
    if (renderer.shadowMap.enabled !== shadows) {
      renderer.shadowMap.enabled = shadows; renderer.shadowMap.needsUpdate = true;
      scene.traverse((m) => { const mat = (m as THREE.Mesh).material as THREE.Material | undefined; if (mat) mat.needsUpdate = true; });
    }
    venue.setEffects({ dust: Q.dust, cones: Q.cones && !dev.includes('nobeams'), screenFps: Q.screenFps, glow: !lite, cheap: live ? cheapened : Q.cheap }); // en vivo no se recompila nada
    if (live) return;
    // sombreado barato: una sola vez y antes de compilar (si el calentamiento baja a este nivel, recompila detrás
    // del loader)
    if (Q.cheap && !cheapened) { cheapen(scene); cheapened = true; }
    dpr = Math.min(Math.max(dpr, Q.minDpr), Q.maxDpr);
    resize();
  };
  applyTier(tier);

  /** Shaders listos antes de mostrar: se compila con TODO visible (conos y pozo del enfoque incluidos) y contra el
   *  destino real del render (el canvas). Todos juntos: con KHR_parallel_shader_compile renderer.compile solo los
   *  encola y el driver los compila en paralelo sin trabar el hilo (antes, de a un objeto esperando cada uno, se
   *  serializaban: ~5 s en desktop). El avance es real: programas listos sobre el total */
  const compileAll = async (onStep?: (k: number) => void, meanwhile?: () => Promise<void>) => {
    const hiddenObjs: THREE.Object3D[] = [];
    scene.traverse((ob) => { if (!ob.visible) { hiddenObjs.push(ob); ob.visible = true; } });
    camera.position.copy(SHOTS.wide.pos); camera.lookAt(SHOTS.wide.look); camera.updateMatrixWorld();
    const mats = renderer.compile(scene, camera), total = mats.size || 1;
    hiddenObjs.forEach((ob) => (ob.visible = false));
    await meanwhile?.(); // mientras el driver compila en paralelo
    while (mats.size) {
      for (const m of mats) { const p = (renderer.properties.get(m) as { currentProgram?: { isReady: () => boolean } }).currentProgram; if (!p || p.isReady()) mats.delete(m); }
      onStep?.(1 - mats.size / total);
      if (mats.size) await new Promise((r) => setTimeout(r, 16));
    }
  };
  // las texturas se suben a la GPU de a una (si no, se suben todas juntas en el primer frame: un tirón largo),
  // mientras se compilan los shaders
  const texs = new Set<THREE.Texture>();
  scene.traverse((ob) => { const mat = (ob as THREE.Mesh).material as THREE.Material | undefined; if (mat) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture); });
  await compileAll((k) => prog(0.72 + 0.13 * k), async () => {
    let ti = 0;
    for (const tx of texs) { renderer.initTexture(tx); prog(0.5 + 0.22 * ++ti / texs.size); await tick(); }
    mark('upload');
  });
  mark('compile');

  if (dev.includes('fixdpr')) { dpr = Q.maxDpr; resize(); }
  const draw = () => renderer.render(scene, camera);
  // un frame con TODO a la vista (sin recorte por cámara y con lo oculto incluido): sube la geometría de cada objeto,
  // las sombras y el pase de transmisión del vidrio. Así ningún paso sube ni crea nada la primera vez que aparece
  // (antes era un frame por toma: 9 frames)
  {
    const was: [THREE.Object3D, boolean, boolean][] = [];
    scene.traverse((ob) => { was.push([ob, ob.visible, ob.frustumCulled]); ob.visible = true; ob.frustumCulled = false; });
    renderer.shadowMap.needsUpdate = true;
    draw();
    was.forEach(([ob, v, f]) => { ob.visible = v; ob.frustumCulled = f; });
    prog(0.9);
    await new Promise((r) => raf(() => r(null)));
  }
  mark('warm');

  const look = new THREE.Vector3(), pos = new THREE.Vector3(), tLook = new THREE.Vector3(), tPos = new THREE.Vector3();
  const snapLook = new THREE.Vector3(), snapPos = new THREE.Vector3(); let fov = 38, snapFov = 38, fx = 0.5, fy = 0.5, snapFx = 0.5, snapFy = 0.5, lastCut = state.cut;
  const aim = new THREE.Vector2(), aimTarget = new THREE.Vector2(), lastAim = new THREE.Vector2();
  const tint = new THREE.Color(); let tintK = 0;
  const mood = { beam: 1, cool: 0, tint, tintK: 0, focus: new THREE.Vector3(), focusK: 0, focusWide: false };
  // haz que sigue a la UI: punto en pantalla y fuerza suavizados, proyectados a la escena (piso o escenario)
  const fNdc = new THREE.Vector2(), fGoal = new THREE.Vector2(), fDir = new THREE.Vector3(); let fK = 0;
  let firstShadow = true, fc = 0;
  const dbgV = new THREE.Vector3();
  const dest = new THREE.PerspectiveCamera(38, 1, 0.05, 40); let autoOut = false;
  const timer = new THREE.Timer();
  let running = true, visible = true, n = 0, acc = 0, lastRender = -1, paused = false, hot = 0, drawn = 0;
  /** con state.hold el reloj de la escena queda en 0 (frame 0, igual a la imagen del hero) */
  let tOff = 0;
  // calentamiento: la escena corre detrás del loader hasta tener 10 frames seguidos dentro del presupuesto (de 60 fps,
  // o de 30 si quedó en 30 fijos). Si no llega, baja la resolución, después fija 30 y después baja de nivel (acá
  // todavía se puede recompilar: nadie lo ve). Pasado el límite, entra en bajo
  const BUDGET = 1000 / 60 * 1.3, BUDGET30 = 1000 / 30 * 1.2;
  let warm: { ok: number; n: number; list: number[]; done: () => void } | null = null;
  const ready = new Promise<void>((done) => { warm = { ok: 0, n: 0, list: [], done }; });
  const retier = async (t: Tier) => {
    paused = true;
    applyTier(t);
    await compileAll();
    renderer.shadowMap.needsUpdate = true;
    paused = false;
  };
  const warmStep = (ms: number) => {
    const w = warm!;
    w.list.push(ms); w.ok = ms < (lock30 ? BUDGET30 : BUDGET) ? w.ok + 1 : 0;
    prog(0.92 + 0.08 * Math.min(1, w.ok / 10));
    const done = () => {
      const s = [...w.list].sort((a, b) => a - b); firstMs = s[s.length >> 1] ?? 0;
      warm = null; timer.update(); n = 0; acc = 0; prog(1); w.done();
    };
    if (w.ok >= 10) return done();
    if (late()) {
      // límite de seguridad: entra igual, en el nivel más bajo (compilado acá mismo, de una)
      if (tier !== 'low' && !forced) { applyTier('low'); renderer.compile(scene, camera); }
      lock30 = true;
      return done();
    }
    // cada 12 frames sin estabilizarse: primero baja la resolución (barato: no recompila nada), de a 0,25 o de a 0,5
    // si está muy lejos; ya en el DPR mínimo, si sostiene 30, 30 fijos; si ni eso, baja el nivel
    if (++w.n % 12 === 0) {
      const s = w.list.slice(-12).sort((a, b) => a - b), med = s[6];
      if (med > (lock30 ? BUDGET30 : BUDGET)) {
        w.ok = 0;
        if (!lock30 && !fixDpr && dpr > Q.minDpr) { dpr = Math.max(Q.minDpr, dpr - (med > BUDGET * 1.8 ? 0.5 : 0.25)); resize(); }
        else if (!lock30 && med <= BUDGET30) lock30 = true;
        // muy lejos del presupuesto, directo al nivel bajo: cada cambio de sombras o de sombreado recompila (~1 s)
        else if (!forced && tier !== 'low') { lock30 = false; void retier(med > BUDGET * 1.5 ? 'low' : lower(tier)); }
        else { lock30 = true; return done(); } // ya en el piso: 30 fijos, esperar no mejora nada
      }
    }
    if (w.n >= 240) { lock30 = true; done(); }
  };

  const frame = () => {
    if (!running) return;
    raf(frame);
    if (!visible || o.hidden() || paused) return;
    timer.update();
    if (state.hold) tOff = timer.getElapsed();
    const t = timer.getElapsed() - tOff, now = timer.getElapsed();
    if (warm) warmStep(timer.getDelta() * 1000);
    // tope de fps: sin tope en las transiciones ni mientras el haz se mueve; en reposo, el del nivel;
    // detrás de un paso atenuado (velo ≥ 0,6: agenda, carta, galería…) la escena casi no se ve y alcanza con menos.
    // Con 30 fijos, 30 siempre (también en las transiciones): un frame cada 2 refrescos a 60 Hz, cada 3 a 90 Hz
    const moving = state.blend < 1 || Math.abs(state.focus.k - fK) > 0.01;
    const rest = state.mood.dim >= 0.6 ? Q.dimFps : Q.restFps;
    const cap = warm ? 0 : lock30 ? Math.min(30, rest) : moving ? 0 : rest;
    if (cap && cap < 60 && now - lastRender < 1 / cap - 0.004) return;
    const dt = Math.min(0.1, now - lastRender); // entre frames dibujados (con tope, el delta del timer es de un refresco)
    lastRender = now;
    // Ajuste en vivo, con la resolución quieta (redimensionar el canvas es un tirón de cientos de ms). Ventanas de 30
    // frames dibujados sin el tope de los pasos atenuados: si a 60 dos ventanas seguidas pasan de 18,5 ms, 30 fijos
    // (y no vuelve: sin oscilar); si a 30 tres ventanas pasan de 40 ms, baja efectos baratos, con la cámara quieta
    if (!warm && !fixDpr && (!cap || cap >= 60 || (lock30 && cap === 30))) {
      acc += dt;
      if (++n === 30) {
        const ms = (acc / n) * 1000; n = 0; acc = 0;
        hot = ms > (lock30 ? BUDGET30 : 18.5) ? hot + 1 : 0;
        if (!lock30 && hot >= 2) { lock30 = true; hot = 0; }
      }
      if (lock30 && hot >= 3 && tier !== 'low' && !forced && state.blend >= 1) { hot = 0; applyTier(lower(tier), true); }
    } else { n = 0; acc = 0; }
    if (!state.keys.length) return;
    // toma del destino (o del tramo del recorrido dentro del paso). El calentamiento se mide siempre en el hero (el
    // plano general, el más pesado: todo el escenario a la vista), aunque se entre por un link a otro paso
    const sm = sample(state.keys, warm ? 0 : state.y);
    const a = SHOTS[sm.a.shot], b = SHOTS[sm.b.shot], k = sm.k;
    const portrait = camera.aspect < 0.9;
    tPos.lerpVectors(a.pos, b.pos, k);
    tLook.lerpVectors(a.look, b.look, k);
    const fa = portrait ? sm.a.focusP : sm.a.focus, fb = portrait ? sm.b.focusP : sm.b.focus;
    // al arrancar un cambio de paso se congela la toma actual y se mezcla hacia la nueva
    if (state.cut !== lastCut) { lastCut = state.cut; snapPos.copy(pos); snapLook.copy(look); snapFov = fov; snapFx = fx; snapFy = fy; }
    const bl = state.blend;
    pos.lerpVectors(snapPos, tPos, bl);
    look.lerpVectors(snapLook, tLook, bl);
    fov = lerp(snapFov, lerp(a.fov, b.fov, k) * (portrait ? 1.45 : 1), bl);
    fx = lerp(snapFx, lerp(fa[0], fb[0], k), bl); fy = lerp(snapFy, lerp(fa[1], fb[1], k), bl);
    // leve cámara en mano
    camera.position.set(pos.x + Math.sin(t * 0.35) * 0.03, pos.y + Math.sin(t * 0.5) * 0.015, pos.z);
    camera.lookAt(look);
    camera.fov = fov;
    // corre el encuadre para que el punto de mira caiga en (fx, fy) y quede libre la zona del texto
    camera.setViewOffset(w, h, (0.5 - fx) * w, (0.5 - fy) * h, w, h);
    if (state.hold) aim.set(0, 0); else aim.lerp(aimTarget.set(state.aim.x, state.aim.y), 0.06);
    // las sombras dependen solo de las luces: se recalculan cuando los PAR se movieron
    // mientras se mueven, un frame sí y uno no: son dos mapas de 2048 que se redibujan enteros (con el mouse en
    // movimiento era el costo más grande del frame en desktop); la mira ya viene suavizada y el salto no se ve
    const shadowTurn = (++fc & 1) === 0;
    if ((shadowTurn && aim.distanceToSquared(lastAim) > 0.0004) || firstShadow) { renderer.shadowMap.needsUpdate = true; lastAim.copy(aim); firstShadow = false; }
    tintK += (state.tint.k - tintK) * 0.05; tint.set(state.tint.color);
    mood.beam = state.mood.beam * (1 + tintK * 0.35); mood.cool = state.mood.cool; mood.tintK = tintK * 0.6;
    // enfoque automático (touch): exponencial de salida, ~95 % a los 270 ms y ~99 % a los 410 ms, al entrar y al salir.
    // Hover en desktop: igual que antes (0,12 s)
    if (state.focus.slow) autoOut = true; else if (fK < 0.01) autoOut = false;
    const ease = 1 - Math.exp(-dt / (autoOut ? 0.09 : 0.12)), prevK = fK;
    fK += (state.focus.k - fK) * ease;
    const px = fNdc.x, py = fNdc.y;
    // en el enfoque automático el punto en pantalla ya es el final: el haz va derecho, sin curvas
    if (state.focus.k > 0) fNdc.lerp(fGoal.set(state.focus.x, state.focus.y), fK < 0.02 || state.focus.slow ? 1 : ease);
    if (fK > 0.001) {
      // se proyecta con la cámara de DESTINO (la toma del paso, sin el temblor de cámara en mano): a mitad de una
      // transición la cámara actual mira todavía la toma anterior, y el rayo al botón caía en cualquier lado
      dest.position.copy(tPos); dest.lookAt(tLook); dest.fov = lerp(a.fov, b.fov, k) * (portrait ? 1.45 : 1); dest.aspect = camera.aspect;
      dest.setViewOffset(w, h, (0.5 - lerp(fa[0], fb[0], k)) * w, (0.5 - lerp(fa[1], fb[1], k)) * h, w, h);
      dest.updateMatrixWorld(); dest.updateProjectionMatrix();
      // el rayo al control se apoya en el piso (o, si mira por encima del horizonte, a la distancia del escenario)
      fDir.set(fNdc.x, fNdc.y, 0.5).unproject(dest).sub(dest.position).normalize();
      const far = dest.position.distanceTo(tLook);
      const tFloor = fDir.y < -0.05 ? -dest.position.y / fDir.y : far;
      mood.focus.copy(dest.position).addScaledVector(fDir, Math.min(Math.max(tFloor, 1.5), far * 1.3));
      // las sombras se recalculan solo mientras el haz se mueve
      if (shadowTurn && (Math.abs(fK - prevK) > 0.002 || Math.abs(fNdc.x - px) + Math.abs(fNdc.y - py) > 0.0005)) renderer.shadowMap.needsUpdate = true;
    }
    mood.focusK = fK; mood.focusWide = !!state.focus.slow;
    venue.update(t, aim, mood);
    if (import.meta.env.DEV && o.onDebug) { // dónde cae el haz en pantalla (tests/light.spec.ts lo compara con el botón)
      dbgV.copy(venue.focusTarget).project(camera);
      const lt = { x: dbgV.x, y: dbgV.y, k: fK };
      dbgV.copy(venue.focusTarget).project(dest); // dónde va a quedar cuando llegue la cámara
      o.onDebug({ lightTarget: lt, lightTargetDest: { x: dbgV.x, y: dbgV.y, k: fK }, blend: state.blend, quality: tier, dpr, benchMs: +firstMs.toFixed(1) });
    }
    draw(); drawn++;
  };
  frame();
  await ready;
  mark('ready');

  /** métricas del último frame + memoria de GPU estimada (texturas con mipmaps, geometría y framebuffers) */
  const stats = () => {
    const tex = new Set<THREE.Texture>(); let geoB = 0;
    scene.traverse((ob) => {
      const m = ob as THREE.Mesh;
      if (m.geometry) for (const at of Object.values(m.geometry.attributes)) geoB += (at as THREE.BufferAttribute).array.byteLength;
      for (const mat of ([] as THREE.Material[]).concat((m.material as THREE.Material) ?? [])) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) tex.add(v as THREE.Texture);
    });
    let texB = 0; for (const tx of tex) { const im = tx.image as { width?: number; height?: number }; if (im?.width) texB += im.width * (im.height ?? 1) * 4 * (tx.generateMipmaps ? 4 / 3 : 1); }
    const px = canvas.width * canvas.height;
    const fbB = px * 4 * 2 + px * 4 * 4; // canvas + depth; MSAA x4
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs?.length, textures: tex.size,
      texMB: +(texB / 2 ** 20).toFixed(1), geoMB: +(geoB / 2 ** 20).toFixed(1), fbMB: +(fbB / 2 ** 20).toFixed(1), dpr, px, quality: tier, benchMs: +firstMs.toFixed(1) };
  };

  return {
    quality: () => tier,
    resize: (nw: number, nh: number, ndpr: number) => {
      w = nw; h = nh;
      if (ndpr !== deviceDpr) { deviceDpr = ndpr; Q = tierSettings(tier, lite, deviceDpr); dpr = Math.min(Math.max(dpr, Q.minDpr), Q.maxDpr); }
      resize();
    },
    setVisible: (v: boolean) => { visible = v; },
    stats,
    dev: { scene, renderer, venue, camera },
    dispose: () => { running = false; renderer.dispose(); },
    /** para el overlay de ?debug=1 */
    debug: () => ({ gpu, tier, dpr, cheap: cheapened, lock30, drawn, calls: renderer.info.render.calls }),
  };
}

/** 3D en la página */
export async function initHero(canvas: HTMLCanvasElement, state: StageState, lite: boolean, load: Pick<HeroOpts, 'onProgress' | 'deadline' | 'covered'> & { baked?: Promise<Baked | null>; logo: HTMLImageElement }) {
  const img = load.logo; // logo del parche del bombo: lo pide main.ts junto con three
  load.onProgress?.(0.05);
  let fromWorker = false;
  const inputs = Promise.all([img.decode(), (load.baked ?? bake(lite)).then((b) => { performance.mark('hero:baked'); fromWorker = !!b; load.onProgress?.(0.2); return b; })])
    .then(([, baked]) => ({ logo: img, baked }));
  const navH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68;
  const hero = await createHero(canvas, state, {
    onProgress: load.onProgress, deadline: load.deadline, covered: load.covered, lite, query: location.search, inputs, dpr: window.devicePixelRatio, w: canvas.clientWidth, h: canvas.clientHeight,
    mem: (navigator as { deviceMemory?: number }).deviceMemory, cores: navigator.hardwareConcurrency, nav: navH(),
    hidden: () => document.hidden,
    onDebug: (d) => Object.assign(((window as any).__debug ??= {}), d, { baked: fromWorker }),
  });
  // nivel bajo: la viñeta, los degradados y el grano ya van en el shader (scene/cheap.ts): fuera las capas CSS
  document.documentElement.classList.toggle('q-low', hero.debug().cheap);
  window.addEventListener('resize', () => { finish.uNav.value = navH(); hero.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio); });
  const io = new IntersectionObserver(([e]) => hero.setVisible(e.isIntersecting));
  io.observe(canvas);
  if (import.meta.env.DEV) Object.assign(window, { __heroStats: hero.stats, __hero: hero.dev });
  if (/[?&]debug=1/.test(location.search)) debugOverlay(hero.debug);
  return hero;
}

/** ?debug=1 (también en producción): FPS de la escena, frame time, nivel, GPU, DPR, draw calls y carga, cada 0,5 s.
 *  Texto en un div fijo: no suma nada al frame */
function debugOverlay(get: () => { gpu: string; tier: Tier; dpr: number; cheap: boolean; lock30: boolean; drawn: number; calls: number }) {
  const box = document.createElement('div');
  box.className = 'dbg'; box.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  let prev = performance.now(), worst = 0, t0 = prev, n0 = get().drawn;
  const tick = (t: number) => { worst = Math.max(worst, t - prev); prev = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const nav = navigator as { deviceMemory?: number };
  setInterval(() => {
    const d = get(), now = performance.now(), fps = ((d.drawn - n0) * 1000) / (now - t0);
    const ms = (k: string) => performance.getEntriesByName(`hero:${k}`)[0]?.startTime;
    const load = ms('loader-out') ?? ms('ready');
    box.textContent = [
      `FPS ${fps.toFixed(0)}${d.lock30 ? ' (30 fijos)' : ''}`,
      `frame ${fps ? (1000 / fps).toFixed(1) : '-'} ms · peor ${worst.toFixed(0)} ms`,
      `nivel ${d.tier}${d.cheap ? ' · sombreado barato' : ''}`,
      `GPU ${d.gpu}`,
      `DPR ${d.dpr} (pantalla ${devicePixelRatio.toFixed(2)})`,
      `draw calls ${d.calls}`,
      `carga ${load ? (load / 1000).toFixed(2) + ' s' : '...'}`,
      `${nav.deviceMemory ?? '?'} GB · ${navigator.hardwareConcurrency} núcleos`,
    ].join('\n');
    t0 = now; n0 = d.drawn; worst = 0;
  }, 500);
}
