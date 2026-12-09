// Salida del renderer: tone mapping, sombras y entorno. Sin postproceso: el composer con bloom (MSAA x4 en targets
// half-float + UnrealBloom) triplicaba el costo del frame en una GPU integrada. El brillo de lentes y haces lo dan
// halos aditivos y la intensidad de los conos (models/stage.ts, effects.glow). createPost queda solo para los renders
// estáticos (scripts/render.ts), donde el costo no importa.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** env = false: sin environment map (el sombreado barato no lo usa y generarlo cuesta en la carga) */
export function setupRenderer(renderer: THREE.WebGLRenderer, scene: THREE.Scene, envIntensity = 0.3, env = true) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (!env) return;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = envIntensity;
  pmrem.dispose();
}

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, strength = 0.7, threshold = 0.82) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), strength, 0.55, threshold);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.setSize(w, h);
  return { composer, bloom };
}
