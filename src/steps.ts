// Navegación por pasos: el documento no scrollea; cada gesto (rueda, swipe, teclado) avanza o retrocede un paso.
// Por qué propio y no scroll-snap nativo: con el documento quieto la barra de URL de iOS/Android no se mueve
// y no hay rebote, y el snap nativo no garantiza "un gesto = un paso" con inercia ni espera al scroll interno.
//
// Scroll interno: si el gesto cae dentro de un [data-scroll] (o de un paso que no entra en pantalla) y ese
// elemento todavía puede moverse en esa dirección, el gesto es suyo. Recién en el borde, un gesto NUEVO cambia de paso.

export interface Steps {
  go: (i: number) => void;
  readonly index: number;
  lock: (on: boolean) => void;
}

/** transition(from, to) anima el cambio y devuelve cuánto dura (ms); durante ese tiempo se ignoran los gestos */
export function createSteps(els: HTMLElement[], transition: (from: number, to: number) => number, onChange: (i: number) => void): Steps {
  let cur = 0, busy = false, locked = false;
  const last = els.length - 1;

  const canScroll = (el: HTMLElement, dir: number) =>
    dir > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2;
  /** ¿algún contenedor con scroll entre el target y el paso puede moverse en esa dirección? */
  const scrollable = (t: EventTarget | null, dir: number) => {
    for (let el = t instanceof Element ? (t as HTMLElement) : null; el && el !== document.body; el = el.parentElement) {
      const isStep = el.hasAttribute('data-step');
      if ((isStep || el.hasAttribute('data-scroll')) && canScroll(el, dir)) return true;
      if (isStep) break;
    }
    return false;
  };

  function go(i: number) {
    i = Math.max(0, Math.min(last, i));
    if (i === cur || busy) return;
    const from = cur;
    cur = i; busy = true;
    // primero la transición (lee estilos para armar las animaciones) y después inert (los ensucia): al revés, cada
    // lectura forzaba a recalcular los estilos de toda la página en el mismo click (~26 ms con CPU 4x)
    const ms = transition(from, i);
    els.forEach((el, k) => (el.inert = k !== i));
    onChange(i);
    history.replaceState(null, '', i ? `#${els[i].id}` : location.pathname + location.search);
    setTimeout(() => { busy = false; els[i].focus({ preventScroll: true }); }, ms);
  }
  const step = (d: number) => go(cur + d);

  // ---------- rueda / trackpad ----------
  // Un gesto termina cuando pasan 200 ms sin eventos: la cola de inercia del trackpad sigue siendo el mismo gesto.
  let lastWheel = 0, used = false, acc = 0;
  window.addEventListener('wheel', (e) => {
    if (locked) return;
    const now = performance.now();
    if (now - lastWheel > 200) { used = false; acc = 0; }
    lastWheel = now;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // horizontal: carrusel, chips
    const dir = Math.sign(e.deltaY);
    if (!dir) return;
    if (scrollable(e.target, dir)) { used = true; return; } // el gesto es del scroll interno
    e.preventDefault();
    if (used || busy) return;
    acc += e.deltaY;
    if (Math.abs(acc) < 24) return; // micro movimientos del trackpad
    used = true; acc = 0;
    step(dir);
  }, { passive: false });

  // ---------- touch ----------
  let t0: { x: number; y: number; down: boolean; up: boolean; target: EventTarget | null } | null = null;
  window.addEventListener('touchstart', (e) => {
    if (locked || e.touches.length > 1) { t0 = null; return; }
    const p = e.touches[0];
    // si al empezar el gesto el contenido todavía podía moverse, este gesto no cambia de paso
    t0 = { x: p.clientX, y: p.clientY, down: !scrollable(e.target, 1), up: !scrollable(e.target, -1), target: e.target };
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (!t0 || locked) return;
    const p = e.touches[0], dy = t0.y - p.clientY, dx = t0.x - p.clientX;
    if (Math.abs(dx) > Math.abs(dy)) return; // horizontal: nativo
    if (scrollable(t0.target, Math.sign(dy))) return; // scroll interno nativo
    if (e.cancelable) e.preventDefault(); // sin rebote ni pull-to-refresh
  }, { passive: false });
  window.addEventListener('touchend', (e) => {
    if (!t0 || locked) return;
    const p = e.changedTouches[0], dy = t0.y - p.clientY, dx = t0.x - p.clientX;
    const ok = Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx) * 1.2;
    if (ok && !busy && (dy > 0 ? t0.down : t0.up)) step(dy > 0 ? 1 : -1);
    t0 = null;
  }, { passive: true });

  // ---------- teclado ----------
  window.addEventListener('keydown', (e) => {
    if (locked || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest?.('input, textarea, select, [contenteditable]')) return;
    const k = e.key;
    const d = k === 'ArrowDown' || k === 'PageDown' ? 1 : k === 'ArrowUp' || k === 'PageUp' ? -1
      : k === ' ' ? (e.shiftKey ? -1 : 1) : k === 'Home' ? -99 : k === 'End' ? 99 : 0;
    if (!d) return;
    // controles que usan sus propias teclas (calendario, pestañas, carrusel)
    const local = t.closest?.('[data-keys-local]') as HTMLElement | null;
    if (local && !(local.dataset.keysLocal === 'x' && (k === 'ArrowUp' || k === 'ArrowDown' || k === 'PageUp' || k === 'PageDown' || k === ' '))) return;
    if (k === ' ' && t.closest?.('button, a, summary')) return; // espacio activa el control
    if (Math.abs(d) === 1 && scrollable(t, d)) return; // flechas mueven la lista con foco
    e.preventDefault();
    if (busy) return;
    Math.abs(d) === 99 ? go(d > 0 ? last : 0) : step(d);
  });

  // ---------- anclas: #agenda, #carta… ----------
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[href^="#"]') as HTMLAnchorElement | null;
    if (!a) return;
    const i = els.findIndex((el) => `#${el.id}` === a.getAttribute('href'));
    if (i < 0) return;
    e.preventDefault();
    go(i);
  });

  // hash cambiado desde afuera (link externo, la barra de direcciones): va a ese paso.
  // Los pasos no apilan historial (replaceState), así que "atrás" sale de la página en vez de recorrer pasos.
  window.addEventListener('hashchange', () => {
    const i = els.findIndex((el) => `#${el.id}` === location.hash);
    if (i >= 0) go(i);
  });

  // estado inicial (deep link por paso)
  const start = els.findIndex((el) => `#${el.id}` === location.hash);
  cur = start > 0 ? start : 0;
  els.forEach((el, k) => { el.inert = k !== cur; el.tabIndex = -1; });

  return {
    go,
    get index() { return cur; },
    lock: (on) => { locked = on; },
  };
}
