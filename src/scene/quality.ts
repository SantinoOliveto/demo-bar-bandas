// Niveles de calidad del 3D. Se elige uno al cargar, sin benchmark largo: por la GPU, la memoria y los núcleos del
// equipo (detectTier). Después el calentamiento detrás del loader lo confirma y, en vivo, si el FPS no llega, primero
// fija 30 fps parejos y después baja efectos (hero.ts).
// La geometría y las texturas de los modelos son siempre las mismas. Lo que cambia es cómo se ilumina y se compone:
// resolución, sombreado (PBR o barato), haces, polvo, sombras y fps de lo que está detrás de un paso atenuado.
// Para probar uno a mano: ?quality=low | medium | high.

export type Tier = 'low' | 'medium' | 'high';
export const TIERS: Tier[] = ['low', 'medium', 'high'];

export interface TierSettings {
  /** tope y piso del DPR del canvas (el calentamiento se mueve entre los dos) */
  maxDpr: number; minDpr: number;
  /** fracción de las partículas de polvo que se dibujan */
  dust: number;
  /** conos volumétricos de todos los PAR (el del haz que sigue a la UI se dibuja siempre) */
  cones: boolean;
  shadows: boolean;
  /** sombreado barato (scene/cheap.ts): Phong/Lambert en vez de PBR, sin environment map, conos sin ruido 3D y la
   *  viñeta y el grano adentro del shader en vez de capas CSS. Se decide en la carga (cambiarlo recompila) */
  cheap: boolean;
  /** fps de la imagen de la pantalla del fondo */
  screenFps: number;
  /** tope de fps en reposo y cuando el paso tapa la escena (velo ≥ 0,6); en las transiciones no hay tope */
  restFps: number; dimFps: number;
}

export function tierSettings(tier: Tier, lite: boolean, deviceDpr: number): TierSettings {
  const dpr = (cap: number) => Math.min(deviceDpr, cap);
  // desktop: antes de sacar efectos se baja la resolución (hasta 0,75 del DPR: la escena es oscura y de luces
  // suaves, se nota mucho menos que perder las sombras o los haces; el texto es HTML y queda nítido)
  const floor = dpr(lite ? 1 : 0.75);
  if (tier === 'high') return { maxDpr: dpr(2), minDpr: floor, dust: 1, cones: !lite, shadows: !lite, cheap: false, screenFps: lite ? 15 : 20, restFps: 60, dimFps: 30 };
  if (tier === 'medium') return { maxDpr: dpr(1.5), minDpr: floor, dust: 0.6, cones: !lite, shadows: false, cheap: false, screenFps: 12, restFps: 60, dimFps: 30 };
  // bajo (Galaxy A32 y similares): mismo escenario y mismas luces con sombreado barato, DPR entre 1 y 1,25 y poco
  // polvo. Los conos casi no cuestan en desktop y son la firma de la escena: ahí quedan
  return { maxDpr: dpr(1.25), minDpr: dpr(lite ? 1 : 0.75), dust: 0.3, cones: !lite, shadows: false, cheap: true, screenFps: 8, restFps: 30, dimFps: 20 };
}

/** GPUs donde el cuello es el fill rate: Mali-G31/G5x (la del Galaxy A32 es una G52 o una G57), Mali-T y 4xx,
 *  Adreno 3xx a 61x, PowerVR, y render por software */
const LOW_GPU = /mali-(g[35]\d|t\d|4\d\d)|adreno\D*([3-5]\d\d|6[01]\d)(?!\d)|powervr|swiftshader|llvmpipe/i;

/** Nivel inicial sin medir nada: por la GPU (WEBGL_debug_renderer_info), la memoria (navigator.deviceMemory) y los
 *  núcleos. Táctil con GPU o equipo modesto: bajo; táctil: medio; desktop: alto. ?quality= lo fuerza */
export function detectTier(d: { gpu?: string; mem?: number; cores?: number; lite: boolean }, forced?: string | null): Tier {
  if (forced && (TIERS as string[]).includes(forced)) return forced as Tier;
  if (LOW_GPU.test(d.gpu ?? '') || (d.lite && ((d.mem ?? 8) <= 3 || (d.cores ?? 8) <= 4))) return 'low';
  return d.lite ? 'medium' : 'high';
}

/**
 * Nivel según ms por frame (60 fps = 16,7 ms). Hasta 18 ms llega a 60; hasta 25 ms (~40 fps) se le sacan efectos;
 * más, nivel bajo. Lo usan los tests de las reglas de niveles.
 */
export function pickTier(frameMs: number, forced?: string | null): Tier {
  if (forced && (TIERS as string[]).includes(forced)) return forced as Tier;
  return frameMs <= 18 ? 'high' : frameMs <= 25 ? 'medium' : 'low';
}

export const lower = (t: Tier): Tier => TIERS[Math.max(0, TIERS.indexOf(t) - 1)];
