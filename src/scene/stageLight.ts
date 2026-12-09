// Luz del escenario ↔ UI. Este módulo es el ÚNICO que escribe StageState.aim (mira de los PAR) y StageState.focus
// (el haz que se posa sobre un control), y el único que escucha puntero y foco para la luz. Qué se permite lo decide
// lightPolicy.ts según el dispositivo y el paso. Nadie más tiene que tocar stage.aim / stage.focus.
//
//   const light = createStageLight(stage, { enabled })   enabled = hay 3D (sin reduced motion)
//   light.step(id)             al cambiar de paso (suelta todo)
//   light.settle(id)           cuando el paso terminó de entrar (main lo agenda con el reloj de GSAP)
//   light.tick(time)           cada frame (barrido de los PAR en touch, seguimiento del botón enfocado)
//
// El 3D interpola un único target de luz (hero.ts), sin crear luces ni recompilar materiales.
import type { StageState } from './path';
import { lightPolicy, movesLight, TOUCH_QUERY, type Device, type LightPlan } from './lightPolicy';

export interface StageLight {
  /** cambio de paso: suelta todo y vuelve a la coreografía base */
  step: (id: string) => void;
  /** el paso `id` terminó de entrar: aplica el reposo o el enfoque automático que diga la política */
  settle: (id: string) => void;
  tick: (time: number) => void;
  readonly device: Device;
}

export function createStageLight(state: StageState, { enabled }: { enabled: boolean }): StageLight {
  const mq = matchMedia(TOUCH_QUERY);
  let device: Device = mq.matches ? 'touch' : 'mouse';
  let stepId = '', plan: LightPlan = lightPolicy(device, stepId);
  let held: Element | null = null, heldSoft = false;
  let rested: Element | null = null;
  let auto: Element | null = null;

  const ndc = (x: number, y: number) => [(x / innerWidth) * 2 - 1, -((y / innerHeight) * 2 - 1)];
  const sync = () => {
    const f = state.focus;
    const el = auto ?? held ?? rested;
    if (!enabled || !el || !el.isConnected) { f.k = 0; f.slow = false; }
    else {
      // centro del control en el layout FINAL: se descuentan los desplazamientos de la animación de entrada
      // (transform de GSAP en el control y sus contenedores), así se mide bien desde el primer frame de la transición
      const r = el.getBoundingClientRect();
      let dx = 0, dy = 0;
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const t = getComputedStyle(a).transform;
        if (t !== 'none') { const m = new DOMMatrixReadOnly(t); dx += m.m41; dy += m.m42; }
        if (a.hasAttribute('data-step')) break;
      }
      [f.x, f.y] = ndc(r.left + r.width / 2 - dx, r.top + r.height / 2 - dy);
      f.slow = !!auto;
      f.k = auto || (held && !heldSoft) ? 1 : held ? 0.5 : 0.375;
    }
    if (import.meta.env.DEV) Object.assign(((window as any).__debug ??= {}), { device, step: stepId, focus: { ...f } });
  };

  /** aplica el reposo o el enfoque automático del paso (main lo llama apenas arranca la transición) */
  const settle = (id: string) => {
    const step = document.getElementById(id);
    if (id !== stepId || !step) return;
    if (plan.rest) rested = step.querySelector(plan.rest);
    if (plan.auto) {
      // el pozo CSS se dibuja aunque no haya 3D (reduced motion): ya está puesto al llegar
      step.classList.add('is-lit');
      auto = step.querySelector(plan.auto.main);
    }
    sync();
  };
  const go = (id: string) => {
    stepId = id; plan = lightPolicy(device, id);
    held = rested = auto = null;
    document.querySelectorAll('.is-lit').forEach((x) => x.classList.remove('is-lit'));
    sync();
  };

  // ---- entradas: todas pasan por la política ----
  const btnOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.('.btn') as HTMLElement | null;
  const take = (b: HTMLElement | null) => { if (!b || !plan.controlFocus) return; held = b; heldSoft = !!b.closest('.sheet, .step--datos'); sync(); };
  const drop = (b: HTMLElement | null) => { if (b && b === held) { held = null; sync(); } };
  if (enabled) {
    window.addEventListener('pointermove', (e) => {
      if (!plan.followPointer || !movesLight(e)) return;
      state.aim.x = (e.clientX / innerWidth) * 2 - 1; state.aim.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    document.addEventListener('pointerover', (e) => { if (movesLight(e)) take(btnOf(e.target)); });
    document.addEventListener('pointerout', (e) => { const b = btnOf(e.target); if (b && !b.contains(e.relatedTarget as Node)) drop(b); });
    document.addEventListener('pointerdown', (e) => { if (movesLight(e)) take(btnOf(e.target)); });
    // solo el foco que viene del teclado (no el que deja un toque ni el foco programático de la ficha)
    let keyboard = false;
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') keyboard = true; }, true);
    document.addEventListener('pointerdown', () => (keyboard = false), true);
    document.addEventListener('focusin', (e) => { const b = btnOf(e.target); if (keyboard && b?.matches(':focus-visible')) take(b); });
    document.addEventListener('focusout', (e) => drop(btnOf(e.target)));
    // rotación, resize y barra de URL mueven el botón en pantalla
    window.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('resize', sync);
  }
  // si cambia el tipo de equipo (tablet con teclado, emulación en DevTools) se rearma el paso actual
  mq.addEventListener('change', () => { device = mq.matches ? 'touch' : 'mouse'; go(stepId); settle(stepId); });

  return {
    get device() { return device; },
    step: go,
    settle,
    tick: (time) => {
      // touch: los PAR barren solos, la coreografía base no depende de ningún toque
      if (!plan.followPointer) { state.aim.x = Math.sin(time * 0.35) * 0.6; state.aim.y = Math.cos(time * 0.27) * 0.35; }
      // el target se mide en su layout final (al arrancar el paso) y se relee en resize/visualViewport: sin lecturas de layout por frame
    },
  };
}
