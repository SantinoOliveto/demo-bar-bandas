// Política de la luz del escenario: la ÚNICA regla de qué puede mover el haz y la mira de los PAR.
// stageLight.ts es el único módulo que escribe StageState.aim / StageState.focus, y siempre pregunta acá.
//
// touch  = (hover: none) and (pointer: coarse): teléfonos y tablets táctiles. Ningún toque mueve la luz:
//          los PAR barren solos y el haz solo se posa, solo, en los pasos de AUTO_FOCUS.
// mouse  = todo lo demás (desktop): los PAR siguen al mouse y el haz va al control con hover o foco de teclado.
// Además, en cualquier equipo, solo un puntero de tipo "mouse" mueve la luz (un dedo sobre una laptop táctil no).

export type Device = 'touch' | 'mouse';

export const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';

/**
 * Pasos con enfoque automático en touch. block = lo que el pozo tiene que abarcar; main = dónde va el centro.
 * Para sumar uno: agregalo acá y en tests/light.spec.ts. Ningún otro paso mueve la luz en touch.
 */
export const AUTO_FOCUS: Record<string, { block: string; main: string }> = {
  reservar: { block: '.cta__ctas', main: '.cta__ctas .btn:not(.btn--sec)' },
};

export interface LightPlan {
  /** la mira de los PAR sigue al mouse (si no, barren solos) */
  followPointer: boolean;
  /** un control con hover, presión del mouse o foco de teclado atrae el haz */
  controlFocus: boolean;
  /** reposo del paso sin control activo (selector), o null */
  rest: string | null;
  /** enfoque automático del paso (solo touch), o null */
  auto: { block: string; main: string } | null;
}

export function lightPolicy(device: Device, stepId: string): LightPlan {
  const touch = device === 'touch';
  return {
    followPointer: !touch,
    controlFocus: !touch,
    rest: !touch && stepId === 'datos' ? '[data-light-rest]' : null,
    auto: touch ? AUTO_FOCUS[stepId] ?? null : null,
  };
}

/** Solo el mouse mueve la luz: los eventos de dedo y lápiz se ignoran siempre */
export const movesLight = (e: { pointerType?: string }) => e.pointerType === 'mouse';
