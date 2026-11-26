// API chica entre la UI y el escenario 3D: un haz del escenario se orienta hacia un control de la pantalla.
//
//   stageLight.focusOn(el, { soft })  el haz apunta a `el` (hover, foco o presión). soft = más discreto (escena atenuada)
//   stageLight.release(el?)           suelta el control y el haz vuelve a su reposo
//   stageLight.rest(el | null)        reposo del paso actual: sin control activo, el haz se queda sobre `el`
//                                     (CTA en mobile, logo en el footer); null = coreografía base
//
// Solo escribe en StageState.focus (posición en pantalla + intensidad). El 3D interpola un único target de luz
// (~400 ms, sin saltos), sin crear luces ni recompilar materiales. Con reduced motion no hace nada.
import type { StageState } from './path';

export interface StageLight {
  focusOn: (el: Element, opts?: { soft?: boolean }) => void;
  release: (el?: Element) => void;
  rest: (el: Element | null, opts?: { soft?: boolean }) => void;
}

export function createStageLight(state: StageState, enabled: boolean): StageLight {
  let held: Element | null = null, heldSoft = false;
  let rested: Element | null = null, restSoft = false;
  const sync = () => {
    const el = held ?? rested;
    if (!enabled || !el || !el.isConnected) { state.focus.k = 0; return; }
    const r = el.getBoundingClientRect();
    // centro del control en coordenadas normalizadas de pantalla (-1..1), las mismas que usa la cámara
    state.focus.x = ((r.left + r.width / 2) / innerWidth) * 2 - 1;
    state.focus.y = -(((r.top + r.height / 2) / innerHeight) * 2 - 1);
    const soft = held ? heldSoft : restSoft;
    state.focus.k = (held ? 1 : 0.75) * (soft ? 0.5 : 1);
  };
  if (enabled) window.addEventListener('resize', sync);
  return {
    focusOn: (el, o) => { held = el; heldSoft = !!o?.soft; sync(); },
    release: (el) => { if (!el || el === held) held = null; sync(); },
    rest: (el, o) => { rested = el; restSoft = !!o?.soft; sync(); },
  };
}
