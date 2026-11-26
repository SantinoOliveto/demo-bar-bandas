// Escenario 3D en vivo: un solo canvas fijo detrás de toda la página. La cámara sigue el recorrido
// por pasos (scene/path.ts). Se carga con import() dinámico (el póster es el LCP).
import * as THREE from 'three';
import { setQuality, floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh } from '../models/materials';
import { buildVenue, SHOTS } from '../models/stage';
import { sample, lerp, type StageState } from './path';
import { setupRenderer, createPost } from './post';
import { mergeStatic } from '../models/merge';

export async function initHero(canvas: HTMLCanvasElement, state: StageState, lite: boolean) {
  // Calidad según dispositivo: mobile = texturas chicas, sin haces volumétricos, sin sombras ni bloom
  setQuality(lite ? 256 : 512, lite ? 0.55 : 0.85);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  // resolución adaptativa: arranca en el DPR del equipo (tope 1.25, 1.5 en mobile) y baja si no llega a ~58 fps
  const maxDpr = Math.min(window.devicePixelRatio, lite ? 1.5 : 1.25);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070504);
  scene.fog = new THREE.FogExp2(0x0d0806, 0.05);
  setupRenderer(renderer, scene, 0.12);
  const dbg = import.meta.env.DEV ? location.search : '';
  renderer.shadowMap.enabled = !lite && !dbg.includes('noshadow');
  renderer.shadowMap.autoUpdate = false; // ver needsUpdate en el loop
  renderer.toneMappingExposure = 1.05;

  const logo = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}logo.png`);
  logo.colorSpace = THREE.SRGBColorSpace;
  // Las texturas procedurales se generan de a una, cediendo el hilo entre cada una para no trabar el scroll.
  // Quedan cacheadas y buildVenue las reutiliza.
  const tick = () => new Promise((r) => setTimeout(r, 0));
  for (const make of [floorPlanks, foliage, rugMat, tolex, wallBlack, cymbalMat, drumHead, micMesh]) { make(); await tick(); }
  const venue = buildVenue({ lite: lite || dbg.includes('lite'), logo, beams: !lite && !dbg.includes('nobeams') });
  await tick();
  mergeStatic(venue.group);
  await tick();
  scene.add(venue.group);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  const post = lite || dbg.includes('nobloom') ? null : createPost(renderer, scene, camera, 1, 1, 0.22, 1.6);

  let w = 1, h = 1;
  const resize = () => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    post?.composer.setPixelRatio(renderer.getPixelRatio());
    post?.composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // compilar shaders antes de mostrar para evitar el tirón del primer frame
  renderer.compile(scene, camera);

  const look = new THREE.Vector3(), pos = new THREE.Vector3(), tLook = new THREE.Vector3(), tPos = new THREE.Vector3();
  const snapLook = new THREE.Vector3(), snapPos = new THREE.Vector3(); let fov = 38, snapFov = 38, fx = 0.5, fy = 0.5, snapFx = 0.5, snapFy = 0.5, lastCut = state.cut;
  const aim = new THREE.Vector2(), aimTarget = new THREE.Vector2(), lastAim = new THREE.Vector2();
  const tint = new THREE.Color(); let tintK = 0;
  const mood = { beam: 1, cool: 0, tint, tintK: 0, focus: new THREE.Vector3(), focusK: 0 };
  // haz que sigue a la UI: punto en pantalla y fuerza suavizados (~400 ms), proyectados a la escena (piso o escenario)
  const fNdc = new THREE.Vector2(), fGoal = new THREE.Vector2(), fDir = new THREE.Vector3(); let fK = 0;
  let firstShadow = true;
  const timer = new THREE.Timer();
  let running = true, visible = true, n = 0, acc = 0;

  const frame = () => {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!visible) return;
    timer.update(); const t = timer.getElapsed();
    // medir cada 40 frames y ajustar resolución
    acc += timer.getDelta(); n++;
    if (n === 40) {
      const fps = n / acc; n = 0; acc = 0;
      // < 15 fps = pestaña estrangulada por el navegador (oculta/ocluida): no es una medición real
      const next = fps < 15 ? dpr : fps < 55 ? Math.max(0.6, dpr - 0.15) : fps > 58 && dpr < maxDpr ? Math.min(maxDpr, dpr + 0.1) : dpr;
      if (next !== dpr) { dpr = next; renderer.setPixelRatio(dpr); resize(); }
    }
    if (!state.keys.length) return;
    // toma del destino (o del tramo del recorrido dentro del paso)
    const sm = sample(state.keys, state.y);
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
    aim.lerp(aimTarget.set(state.aim.x, state.aim.y), 0.06);
    // las sombras dependen solo de las luces: se recalculan cuando los PAR se movieron
    if (aim.distanceToSquared(lastAim) > 0.0004 || firstShadow) { renderer.shadowMap.needsUpdate = true; lastAim.copy(aim); firstShadow = false; }
    tintK += (state.tint.k - tintK) * 0.05; tint.set(state.tint.color);
    mood.beam = state.mood.beam * (1 + tintK * 0.35); mood.cool = state.mood.cool; mood.tintK = tintK * 0.6;
    const ease = 1 - Math.exp(-timer.getDelta() / 0.12), prevK = fK;
    fK += (state.focus.k - fK) * ease;
    const px = fNdc.x, py = fNdc.y;
    if (state.focus.k > 0) fNdc.lerp(fGoal.set(state.focus.x, state.focus.y), fK < 0.02 ? 1 : ease);
    if (fK > 0.001) {
      // el rayo de la cámara al control se apoya en el piso (o, si mira por encima del horizonte, a la distancia del escenario)
      fDir.set(fNdc.x, fNdc.y, 0.5).unproject(camera).sub(camera.position).normalize();
      const far = camera.position.distanceTo(look);
      const tFloor = fDir.y < -0.05 ? -camera.position.y / fDir.y : far;
      mood.focus.copy(camera.position).addScaledVector(fDir, Math.min(Math.max(tFloor, 1.5), far * 1.3));
      // las sombras se recalculan solo mientras el haz se mueve
      if (Math.abs(fK - prevK) > 0.002 || Math.abs(fNdc.x - px) + Math.abs(fNdc.y - py) > 0.0005) renderer.shadowMap.needsUpdate = true;
    }
    mood.focusK = fK;
    venue.update(t, aim, mood);
    if (post) post.composer.render(); else renderer.render(scene, camera);
  };
  frame();
  if (import.meta.env.DEV) {
    // benchmark: ms por frame renderizando sincrónicamente (no depende del rAF)
    (window as any).__heroBench = (count = 30, ratio?: number) => {
      if (ratio) { dpr = ratio; renderer.setPixelRatio(ratio); resize(); }
      const gl = renderer.getContext(); renderer.info.autoReset = false; renderer.info.reset(); const t0 = performance.now();
      for (let i = 0; i < count; i++) { renderer.shadowMap.needsUpdate = i % 3 === 0; if (post) post.composer.render(); else renderer.render(scene, camera); }
      gl.finish(); return { ms: +((performance.now() - t0) / count).toFixed(2), calls: Math.round(renderer.info.render.calls / count), tris: Math.round(renderer.info.render.triangles / count) };
    };
  }

  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(canvas);
  document.addEventListener('visibilitychange', () => (visible = !document.hidden));

  return { dispose: () => { running = false; io.disconnect(); renderer.dispose(); } };
}
