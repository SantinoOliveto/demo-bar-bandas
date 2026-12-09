import './styles/main.css';
import gsap from 'gsap';
import { esc } from './markup';
import { PITCH, JOURNEY, MENU, GALLERY, TESTIMONIALS, FAQ, BAR, SOCIAL, MESSAGES, waLink, fmtPrice } from './config';
import { TZ } from './agenda/core';
import { icon, LABEL } from './icons';
import { buildKeys, sample, lerp, TOUR, type Look, type StageState, type Mood } from './scene/path';
import { createSteps } from './steps';
import { createStageLight } from './scene/stageLight';
import { bake } from './scene/bake';
import { EASE, DUR, STAGGER } from './motion';
import { mountAgenda, TYPE_TINT } from './agenda/ui';
import { createShowsRepository } from './agenda/repository';

document.documentElement.classList.add('js');
// si el arranque se rompe (una excepción antes de terminar), la página vuelve a su versión estática con estilo
// en vez de quedar tapada por el loader
let booted = false;
const fallback = () => { if (!booted) document.documentElement.classList.remove('js', 'is-loaded'); };
window.addEventListener('error', fallback, { once: true });

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const lite = matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const srcset = (name: string, widths = [480, 960, 1400]) => widths.map((w) => `${import.meta.env.BASE_URL}renders/${name}-${w}.webp ${w}w`).join(', ');
const two = (n: number) => String(n + 1).padStart(2, '0');
/** lo que hace cada paso al entrar (se completa más abajo) */
let onStep = (_i: number) => {};

// ---------------------------------------------------------------------------
// Contenido desde config.ts
// ---------------------------------------------------------------------------
function render() {
  // el hero ya viene escrito en el HTML (vite.config.ts): acá solo el aviso, que depende del puntero
  $('.hero__hint').append(finePointer ? 'Scrolleá' : 'Deslizá');

  $('[data-pitch]').innerHTML = `<div class="step__in pitch__in">
    <p class="kicker" data-in>${esc(PITCH.label)}</p>
    <h2 class="pitch__title" data-in>${PITCH.title.map(esc).join('<br />')}</h2>
    <ol class="pitch__list">${PITCH.items.map((it, i) => `
      <li data-in><b class="pitch__n" aria-hidden="true">${two(i)}</b><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></li>`).join('')}
    </ol>
  </div>`;

  $('[data-menu-bgs]').innerHTML = MENU.map((m, i) => `
    <div class="menu__bg${i === 0 ? ' is-active' : ''}"><img data-src="${import.meta.env.BASE_URL}renders/${m.bg}-480.webp" data-srcset="${srcset(m.bg, [480, 960])}" sizes="(max-width: 900px) 46vw, 32vw" alt="" decoding="async" /></div>`).join('');
  $('[data-menu-tabs]').innerHTML = MENU.map((m, i) => `
    <li role="presentation"><button class="menu__tab" role="tab" id="tab-${m.id}" aria-controls="panel-${m.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${i}"><small>${two(i)}</small>${esc(m.title)}</button></li>`).join('');
  $('[data-menu-panels]').innerHTML = MENU.map((m, i) => `
    <div class="menu__panel" role="tabpanel" id="panel-${m.id}" aria-labelledby="tab-${m.id}" ${i ? 'hidden' : ''}>
      <h3>${esc(m.title)}</h3>
      <p class="menu__note">${esc(m.note)}</p>
      <ul class="menu__items">${m.items.map((it) => `<li class="menu__item"><b>${esc(it.name)}${'tag' in it && it.tag ? ` <em class="tag">${esc(it.tag)}</em>` : ''}</b><p>${esc(it.desc)}</p><span>${fmtPrice(it.price)}</span></li>`).join('')}</ul>
    </div>`).join('');

  $('[data-car-track]').innerHTML = GALLERY.map((g, i) => {
    const [rw, rh] = g.ratio.split('/');
    return `<figure class="car__slide" role="group" aria-roledescription="foto" aria-label="${i + 1} de ${GALLERY.length}">
      <div class="car__frame"><div class="car__pic" style="--rw:${rw};--rh:${rh}"><img data-src="${import.meta.env.BASE_URL}renders/${g.src}-960.webp" data-srcset="${srcset(g.src, g.ratio === '3/4' ? [480, 960] : undefined)}" sizes="(max-width: 820px) 92vw, 60vw" alt="${esc(g.alt)}" loading="lazy" decoding="async" /></div></div>
      <figcaption><b>${two(i)}</b>${esc(g.caption)}</figcaption>
    </figure>`;
  }).join('');
  $('[data-car-dots]').innerHTML = GALLERY.map(() => '<i></i>').join('');

  $('[data-quotes]').innerHTML = TESTIMONIALS.map((t, i) => `
    <figure class="quote${i ? '' : ' is-on'}" aria-hidden="${i ? 'true' : 'false'}"><blockquote><p>${esc(t.quote)}</p></blockquote><figcaption><b>${esc(t.who)}</b> · ${esc(t.where)}</figcaption></figure>`).join('');

  // acordeón con el sistema de botones: la lámpara y la línea se encienden en la pregunta abierta
  $('[data-faq]').innerHTML = FAQ.map((f, i) => `
    <div class="faq__item"><h3><button type="button" class="btn faq__q" id="faq-q-${i}" aria-expanded="false" aria-controls="faq-a-${i}"><span>${esc(f.q)}</span><i aria-hidden="true"></i></button></h3>
      <div class="faq__a" id="faq-a-${i}" role="region" aria-labelledby="faq-q-${i}"><div><p>${esc(f.a)}</p></div></div></div>`).join('');

  const maps = $<HTMLAnchorElement>('[data-maps]'); maps.href = BAR.mapsUrl; maps.target = '_blank'; maps.rel = 'noopener';
  $('[data-hours]').textContent = BAR.hours;
  const nets: [string, string][] = [['instagram', SOCIAL.instagram], ['whatsapp', waLink(MESSAGES.general)], ...(['youtube', 'spotify', 'tiktok', 'facebook'] as const).map((k) => [k, SOCIAL[k]] as [string, string])];
  $('[data-social]').innerHTML = nets.filter(([, url]) => url).map(([k, url]) =>
    `<li><a class="btn btn--ico" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${LABEL[k]} de Whiskey Resto Bar">${icon(k, 22)}</a></li>`).join('');
  $$('[data-ico]').forEach((el) => { if (el.classList.contains('btn__arr')) el.innerHTML = icon(el.dataset.ico!, 20); else el.outerHTML = icon(el.dataset.ico!, 20); });

}
render();

// ---------------------------------------------------------------------------
// ESCENARIO: una toma por paso. Al cambiar de paso se mezcla desde la toma actual a la nueva.
// ---------------------------------------------------------------------------
const stepEls = $$('[data-step]');
const stage: StageState = {
  y: 0, keys: buildKeys(stepEls.map((s) => s.id), JOURNEY as unknown as Record<string, Look | Look[]>),
  blend: 1, cut: 0, mood: { dim: 0, blur: 0, beam: 1, cool: 0 }, aim: { x: 0, y: 0 }, tint: { color: 0xffa040, k: 0 }, focus: { x: 0, y: 0, k: 0 },
  hold: true,
};
/** UI ↔ luz del escenario: único dueño de stage.aim / stage.focus (regla en src/scene/lightPolicy.ts) */
const light = createStageLight(stage, { enabled: !reduced });
const stageEl = $('.stage');
let live = false;
/** sin 3D (no hay WebGL2, falló, equipo muy débil o se pasó el tope de espera): pósters por paso */
let posterMode = false;
/** reloj de la escena en vivo: arranca en 0 al entrar (con hold queda en el frame 0, igual a la imagen del hero) */
let liveT0 = 0;
/** el haz del escenario se enciende al salir del loader (multiplica la fuerza de los PAR; lo aplica paintStage) */
const beamIn = { k: 0 };
let snapMood: Mood = { ...stage.mood };

// pósters de respaldo (sin 3D): se crean a demanda y se cruzan con fundido
const posters = $('[data-posters]');
const poster = (name: string) => {
  let p = $(`[data-poster="${name}"]`, posters);
  if (!p) {
    p = document.createElement('picture'); p.dataset.poster = name;
    p.innerHTML = `<img src="${import.meta.env.BASE_URL}renders/${name}-960.webp" srcset="${srcset(name, [480, 960])}" sizes="100vw" alt="" decoding="async" />`;
    posters.append(p);
  }
  return p;
};
const showPoster = (name: string) => {
  const p = poster(name);
  wake(p); // la imagen del hero viene en el HTML sin pedir (data-srcset): es solo el respaldo
  if (p.classList.contains('is-active')) return;
  $$('[data-poster]', posters).forEach((x) => x.classList.toggle('is-active', x === p));
};
/** imágenes que no se ven todavía: se piden recién al hacer falta (data-srcset / data-src → srcset / src) */
const wake = (el?: HTMLElement) => el && $$<HTMLImageElement | HTMLSourceElement>('[data-srcset], img[data-src]', el).forEach((m) => {
  if (m.dataset.srcset) m.srcset = m.dataset.srcset;
  if (m instanceof HTMLImageElement && m.dataset.src) m.src = m.dataset.src;
  delete m.dataset.srcset; delete m.dataset.src;
});

let lastDim = '', lastBlur = '';
const paintStage = (time = 0) => {
  const s = sample(stage.keys, stage.y), b = stage.blend, m = stage.mood;
  m.dim = lerp(snapMood.dim, s.dim, b); m.blur = lerp(snapMood.blur, s.blur, b);
  m.beam = lerp(snapMood.beam, s.beam, b) * beamIn.k; m.cool = lerp(snapMood.cool, s.cool, b);
  // solo si cambian: escribir una variable CSS en cada frame fuerza a recalcular estilos aunque el valor sea el mismo
  const dim = m.dim.toFixed(3), blur = m.blur.toFixed(3);
  if (dim !== lastDim) stageEl.style.setProperty('--dim', (lastDim = dim));
  if (blur !== lastBlur) stageEl.style.setProperty('--blur', (lastBlur = blur));
  if (posterMode && !live) showPoster(s.nearest.poster);
  light.tick(stage.hold ? 0 : time - liveT0);
};

let tour: gsap.core.Tween | null = null;
/** segundos por plano del recorrido: ~1,9 s de viaje (power3.inOut) y ~1 s quieta en cada objeto (ver sample() en path.ts) */
const TOUR_SEG = 2.9;
// lineal a propósito: es el reloj del recorrido; el movimiento de cámara ya tiene easing y pausa en cada plano.
// En loop, no ida y vuelta: el último plano es el mismo que el primero, así que vuelve a empezar sin salto
const startTour = (i: number) => {
  const segs = stage.keys.filter((k) => Math.floor(k.y) === i).length - 1;
  tour = gsap.to(stage, { y: i + TOUR, startAt: { y: i }, duration: segs * TOUR_SEG, ease: 'none', repeat: -1 });
};
/** Lleva la cámara al paso `to`. Si el paso tiene varios planos, después los recorre ida y vuelta. */
function aimStage(to: number, from: number, dur: number) {
  tour?.kill(); tour = null;
  const multi = stage.keys.filter((k) => Math.floor(k.y) === to).length > 1;
  const y = to;
  snapMood = { ...stage.mood };
  stage.cut++; stage.y = y; stage.blend = 0;
  gsap.to(stage, {
    blend: 1, duration: dur, ease: EASE.io, overwrite: true,
    onComplete: () => { if (multi && !reduced) startTour(to); },
  });
}

// ---------------------------------------------------------------------------
// PASOS
// ---------------------------------------------------------------------------
const nav = $('[data-nav]');
const dots = $('[data-dots]');
dots.innerHTML = stepEls.map((s, i) => `<button type="button" data-dot="${i}" aria-label="Ir a: ${esc(s.getAttribute('aria-label') ?? '')}"></button>`).join('');
const markStep = (i: number) => {
  $$('[data-dot]', dots).forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'step') : d.removeAttribute('aria-current')));
  nav.classList.toggle('is-scrolled', i > 0);
  document.documentElement.dataset.at = stepEls[i].id;
  onStep(i);
  // precarga: las imágenes de este paso ya; las de los de al lado, cuando termina el cambio de paso (nada de
  // trabajo de fondo en medio de una transición). Sin 3D, también el póster del paso siguiente
  wake(stepEls[i]);
  setTimeout(() => { if (steps.index === i) [i - 1, i + 1].forEach((k) => wake(stepEls[k])); }, STEP_MS);
  const next = stage.keys.find((k) => Math.floor(k.y) === i + 1);
  if (posterMode && !live && next) wake(poster(next.poster));
  // la luz arranca junto con la transición, en paralelo con la cámara: stageLight mide el botón en su layout final
  // (descontando la animación de entrada) y el 3D lo proyecta con la cámara de destino
  const id = stepEls[i].id;
  light.step(id);
  light.settle(id);
};

const inEls = (s: HTMLElement) => $$('[data-in]', s);
/** cuánto dura un cambio de paso (cámara + entrada del texto): durante ese tiempo se ignoran los gestos */
const STEP_MS = Math.round((DUR.slow + 0.08) * 1000);
function transition(from: number, to: number) {
  const out = stepEls[from], inn = stepEls[to], dir = to > from ? 1 : -1;
  gsap.killTweensOf([out, inn, ...inEls(out), ...inEls(inn)]);
  if (reduced) {
    // crossfade sin movimiento (ni de texto ni de cámara)
    gsap.to(out, { autoAlpha: 0, duration: DUR.fast, ease: EASE.in, onComplete: () => out.classList.remove('is-active') });
    inn.classList.add('is-active');
    gsap.set(inEls(inn), { clearProps: 'opacity,visibility,transform' });
    gsap.fromTo(inn, { autoAlpha: 0 }, { autoAlpha: 1, duration: DUR.base, ease: EASE.io, delay: DUR.fast });
    aimStage(to, from, 0.01);
    return 700;
  }
  // 1) sale el texto (fade + leve desplazamiento) 2) la cámara viaja 3) entra el nuevo cuando la cámara llega
  aimStage(to, from, DUR.slow);
  // valores de partida explícitos (fromTo): gsap no tiene que leer los estilos calculados, que acá ya están sucios
  // (cambian clases) y esa lectura forzaba un recálculo de estilos de toda la página en el click
  gsap.fromTo(out, { autoAlpha: 1, y: 0 }, {
    autoAlpha: 0, y: -26 * dir, duration: DUR.fast + 0.1, ease: EASE.in,
    onComplete: () => { out.classList.remove('is-active'); gsap.set(out, { clearProps: 'transform' });  },
  });
  // sin transform en reposo: un transform vuelve al paso contenedor de su velo fixed y lo recorta al borde del paso
  gsap.set(inn, { autoAlpha: 1, clearProps: 'transform' });
  inn.classList.add('is-active');
  // entra cuando la cámara pasó la mitad del viaje y el texto viejo ya no está (sale en 0,3 s)
  gsap.fromTo(inEls(inn), { autoAlpha: 0, y: 26 * dir }, { autoAlpha: 1, y: 0, duration: DUR.med, ease: EASE.out, stagger: STAGGER, delay: DUR.slow * 0.55 });
  const ls = $$('.line > span', inn);
  if (ls.length) gsap.fromTo(ls, { yPercent: 110 }, { yPercent: 0, duration: DUR.slow, ease: EASE.out, stagger: STAGGER, delay: DUR.slow * 0.5 });
  return STEP_MS;
}

if (location.hash === '#mesa') history.replaceState(null, '', '#reservar'); // links viejos al paso que se unió al cierre
const steps = createSteps(stepEls, transition, markStep);
dots.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dot]'); if (b) steps.go(+b.dataset.dot!); });
// estado inicial (puede venir de un link directo, ej. #carta)
{
  const i = steps.index;
  stepEls.forEach((s, k) => { s.classList.toggle('is-active', k === i); gsap.set(s, { autoAlpha: k === i ? 1 : 0 }); });
  stage.y = i;
  if (stage.keys.filter((k) => Math.floor(k.y) === i).length > 1 && !reduced) startTour(i);
  paintStage();
}

// ---------------------------------------------------------------------------
// Loader: tapa la página hasta que el 3D está en vivo y fluido (texturas y geometría del Worker, shaders compilados
// contra el destino real, texturas subidas a la GPU, toda la escena dibujada una vez y 10 frames seguidos dentro
// del presupuesto en el plano general: ver createHero). La línea avanza con esas etapas. Al irse, el haz se enciende
// sobre el escenario.
// Respaldo, nunca en la entrada normal: sin 3D (movimiento reducido, sin WebGL2, ?no3d o error) o pasado el tope
// de espera: entra con la imagen del hero (su frame 0 exacto: ver scripts/hero-shot.mjs) y los pósters por paso.
// Un equipo lento no cae acá: va al nivel bajo, a 30 fps fijos si hace falta. Si el 3D llega después del tope, entra con un fundido sobre la
// imagen, quieto en su frame 0 mientras dura (stage.hold), así que el cambio no se ve.
// ---------------------------------------------------------------------------
const MIN_MS = 500, MAX_MS = 12000;
const t0 = performance.now();
const loaderEl = $('[data-loader]');
const mainEl = $('#main');
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let shownP = 0;
const setP = (p: number) => {
  if (p <= shownP) return; // solo avanza
  shownP = p;
  loaderEl.style.setProperty('--p', p.toFixed(3));
  loaderEl.setAttribute('aria-valuenow', String(Math.round(p * 100)));
};
let revealed = false;
const goLive = () => {
  if (live) return;
  // nunca en medio de un cambio de paso: la cámara se movería sobre una imagen quieta
  if (stage.blend < 1) { setTimeout(goLive, 150); return; }
  live = true;
  document.documentElement.classList.add('is-live');
  // ?heroshot: se queda en el frame 0, con el haz entero, para capturarlo (scripts/hero-shot.mjs)
  if (location.search.includes('heroshot')) { beamIn.k = 1; return; }
  const release = () => { stage.hold = false; liveT0 = gsap.ticker.time; };
  // llegó tarde, sobre la imagen: el mismo frame 0 con fundido, y después arranca
  if (revealed) { beamIn.k = 1; setTimeout(release, DUR.intro * 1000); return; }
  release();
  gsap.to(beamIn, { k: 1, duration: DUR.intro * 1.4, ease: EASE.io, delay: DUR.base });
};
const canvas = $<HTMLCanvasElement>('.stage__canvas');
// sin crear un contexto de prueba: en la segunda visita (con la GPU ocupada liberando el contexto anterior) ese
// getContext sincrónico frenaba el primer pintado 2–4 s. Si el contexto real no se puede crear, initHero falla y
// entra la imagen de respaldo
const hasGL = typeof WebGL2RenderingContext !== 'undefined';
const want3D = !reduced && hasGL && !location.search.includes('no3d'); // ?no3d desactiva el 3D (útil para depurar)
// el canvas queda compuesto detrás del loader mientras se calienta: tapado o con opacidad 0 Chrome no lo presenta,
// y los frames medidos salían rápidos aunque la GPU no diera abasto (el nivel se elegía mal)
if (want3D) document.documentElement.classList.add('is-warm');
const fonts = Promise.race([document.fonts.ready, wait(1000)]);
let heroReady: Promise<boolean> = Promise.resolve(false);
if (want3D) {
  const baked = bake(lite); // en el build ya arrancó desde el HTML (vite.config.ts): acá solo se toma
  // el logo del bombo baja en paralelo con three (WebP: 66 KB contra 260 KB del PNG, mismas medidas)
  const logo = new Image(); logo.src = `${import.meta.env.BASE_URL}logo-860.webp`;
  heroReady = import('./scene/hero')
    .then((m) => { performance.mark('hero:import'); return m.initHero(canvas, stage, lite, { baked, logo, onProgress: setP, deadline: t0 + MAX_MS - 500, covered: () => !revealed }); })
    .then(() => true,
      (e) => { console.warn('3D no disponible, queda la imagen.', e); return false; });
}
Promise.race([Promise.all([fonts, heroReady]).then(([, ok]) => ok), wait(MAX_MS).then(() => false)]).then(async (ok) => {
  if (!ok) {
    // respaldo: la imagen del hero (su versión borrosa inline ya está abajo mientras baja; hasta 2 s de espera)
    posterMode = true; paintStage();
    await Promise.race([$<HTMLImageElement>('.stage__hero img').decode().catch(() => {}), wait(2000)]);
  }
  await wait(MIN_MS - (performance.now() - t0));
  setP(1);
  if (ok) goLive();
  revealed = true;
  document.documentElement.classList.add('is-loaded');
  mainEl.removeAttribute('aria-busy');
  performance.mark('hero:loader-out');
  intro();
  // ?perf: desglose de la carga en la consola (en un teléfono, con Chrome remote debugging). Mismas etapas que
  // scripts/perf.mjs: ms desde que se pidió la página
  if (location.search.includes('perf')) console.table(Object.fromEntries(performance.getEntriesByType('mark').filter((m) => m.name.startsWith('hero:')).map((m) => [m.name.slice(5), Math.round(m.startTime)])));
});
heroReady.then((ok) => { if (ok && revealed) goLive(); }); // llegó después del tope: entra con fundido sobre la imagen
// segunda visita: los chunks salen de la caché (public/sw.js). Después de la carga, para no competir con ella
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
function intro() {
  if (reduced) return;
  const s = stepEls[steps.index];
  const ls = $$('.line > span', s);
  // el texto entra cuando el haz ya empezó a encenderse
  if (ls.length) gsap.fromTo(ls, { yPercent: 110 }, { yPercent: 0, duration: DUR.intro, ease: EASE.out, stagger: STAGGER * 2, delay: DUR.med });
  gsap.fromTo(inEls(s), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: DUR.intro, ease: EASE.out, stagger: STAGGER, delay: DUR.med + DUR.base });
}
if (!reduced) gsap.ticker.add((time) => paintStage(time));
else paintStage();

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------
const agendaIndex = stepEls.findIndex((s) => s.id === 'agenda');
const shows = createShowsRepository();
mountAgenda($('#agenda'), {
  repo: shows,
  lockScroll: (on) => steps.lock(on),
  reveal: () => steps.go(agendaIndex),
  // al abrir una noche, los haces del fondo toman el color del tipo de evento
  onOpen: (shows) => { stage.tint = shows ? { color: TYPE_TINT[shows[0].tipo], k: 1 } : { ...stage.tint, k: 0 }; },
});

// ---------------------------------------------------------------------------
// Preguntas: una abierta por vez (así el paso entra en pantalla); la altura se anima en CSS (grid 0fr → 1fr)
// ---------------------------------------------------------------------------
$('[data-faq]').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.faq__q');
  if (!b) return;
  const open = b.getAttribute('aria-expanded') !== 'true';
  $$('.faq__q').forEach((q) => { const on = q === b && open; q.setAttribute('aria-expanded', String(on)); q.closest('.faq__item')!.classList.toggle('is-open', on); });
});

// ---------------------------------------------------------------------------
// Footer: próxima fecha de la Agenda
// ---------------------------------------------------------------------------
{
  const now = Date.now();
  const dayFmt = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  // una función que ya empezó hace menos de 3 h todavía cuenta como "la próxima"
  shows.getShows({ from: new Date(now - 3 * 3600e3), to: new Date(now + 120 * 864e5) }).then((list) => {
    const s = list[0];
    if (!s) return;
    const when = dayFmt.format(new Date(s.fecha)).replace(/[.,]/g, '').replace(/^./, (c) => c.toUpperCase());
    const box = $('[data-next]');
    $('[data-next-body]', box).innerHTML = `<a class="btn btn--sec footer__next" href="#show=${encodeURIComponent(s.id)}">${icon(s.tipo, 20, 'ico--type')}<span><b>${esc(when)}</b>${esc(s.titulo)}</span><span class="btn__arr">${icon('arrow', 16)}</span></a>`;
    box.hidden = false;
  }).catch(() => {}); // sin agenda, el footer queda con los datos fijos
}

// ---------------------------------------------------------------------------
// Carta: pestañas (verticales en desktop, horizontales en mobile)
// ---------------------------------------------------------------------------
{
  const menu = $('.menu');
  const tabsBox = $('.menu__tabs');
  const tabs = $$<HTMLButtonElement>('.menu__tab');
  const panels = $$('.menu__panel');
  const bgs = $$('.menu__bg');
  const ind = $('.menu__ind');
  const sweep = $('.menu__sweep');
  const scroller = $('[data-menu-panels]');
  let active = 0;
  const moveInd = () => {
    const t = tabs[active];
    const across = getComputedStyle(tabsBox).flexDirection === 'row';
    // base de 100 px escalada al tamaño de la pestaña: se anima solo transform
    ind.style.transform = across ? `translateX(${t.offsetLeft - tabsBox.scrollLeft}px) scaleX(${t.offsetWidth / 100})` : `translateY(${t.offsetTop}px) scaleY(${t.offsetHeight / 100})`;
  };
  const select = (i: number) => {
    if (i === active) return;
    active = i;
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panels.forEach((p, k) => (p.hidden = k !== i));
    bgs.forEach((b, k) => b.classList.toggle('is-active', k === i));
    menu.classList.toggle('is-beer', MENU[i].bg === 'beer');
    scroller.scrollTop = 0;
    tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    moveInd();
    if (reduced) return;
    sweep.classList.remove('is-on'); void sweep.offsetWidth; sweep.classList.add('is-on'); // reinicia el barrido
    gsap.fromTo($$('h3, .menu__note, .menu__item', panels[i]), { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: DUR.slow, ease: EASE.out, stagger: STAGGER });
  };
  menu.classList.add('is-beer');
  new ResizeObserver(moveInd).observe(menu);
  tabsBox.addEventListener('scroll', moveInd, { passive: true });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(i));
    // flechas para moverse entre pestañas (patrón ARIA tabs)
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = (i + d + tabs.length) % tabs.length;
      tabs[n].focus(); select(n);
    });
  });
}

// ---------------------------------------------------------------------------
// Galería: una foto por vez, swipe con snap, flechas y teclado
// ---------------------------------------------------------------------------
{
  const track = $('[data-car-track]');
  const dotsG = $$('i', $('[data-car-dots]'));
  const count = $('[data-car-count]');
  const n = GALLERY.length;
  let gi = -1;
  const paint = (i: number) => {
    if (i === gi) return; gi = i;
    dotsG.forEach((d, k) => d.classList.toggle('is-on', k === i));
    count.textContent = `${two(i)} / ${two(n - 1)}`;
    $$('.car__slide', track).forEach((s, k) => (s.inert = k !== i));
  };
  const goG = (i: number) => { i = (i + n) % n; track.scrollTo({ left: i * track.clientWidth, behavior: reduced ? 'auto' : 'smooth' }); paint(i); };
  track.addEventListener('scroll', () => paint(Math.round(track.scrollLeft / track.clientWidth)), { passive: true });
  track.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { e.preventDefault(); goG(gi + d); }
  });
  $('[data-car-prev]').addEventListener('click', () => goG(gi - 1));
  $('[data-car-next]').addEventListener('click', () => goG(gi + 1));
  paint(0);
}

// ---------------------------------------------------------------------------
// Opiniones: una por vez, rotación suave. Se pausa al tocar, con el mouse encima o con foco.
// ---------------------------------------------------------------------------
{
  const root = $('.quotes');
  const box = $('[data-quotes]');
  const qs = $$('.quote', box);
  const btn = $('[data-q-play]');
  const count = $('[data-q-count]');
  let qi = 0, playing = !reduced, hover = false, timer = 0, onScreen = false;
  const show = (i: number) => {
    qi = (i + qs.length) % qs.length;
    qs.forEach((q, k) => { q.classList.toggle('is-on', k === qi); q.setAttribute('aria-hidden', String(k !== qi)); });
    count.textContent = `${qi + 1} de ${qs.length}`;
  };
  const sync = () => {
    clearInterval(timer);
    const run = playing && !hover && onScreen;
    if (run) timer = window.setInterval(() => show(qi + 1), 7000);
    btn.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    btn.classList.toggle('is-paused', !playing);
    box.setAttribute('aria-live', run ? 'off' : 'polite');
  };
  $('[data-q-prev]').addEventListener('click', () => { show(qi - 1); sync(); });
  $('[data-q-next]').addEventListener('click', () => { show(qi + 1); sync(); });
  btn.addEventListener('click', () => { playing = !playing; sync(); });
  box.addEventListener('pointerdown', () => { playing = false; sync(); });
  root.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; sync(); } });
  root.addEventListener('pointerleave', () => { hover = false; sync(); });
  root.addEventListener('focusin', () => { hover = true; sync(); });
  root.addEventListener('focusout', () => { hover = false; sync(); });
  show(0);
  onStep = (i) => { onScreen = stepEls[i] === root; sync(); };
}

// ---------------------------------------------------------------------------
// Volver arriba: la flecha del footer vuelve al hero por la navegación de pasos, no con scroll
// ---------------------------------------------------------------------------
$('[data-top]').addEventListener('click', () => steps.go(0));
markStep(steps.index);

// botones: :active inmediato en iOS (sin esto Safari no pinta el estado presionado al tocar)
document.addEventListener('touchstart', () => {}, { passive: true });

// ---------------------------------------------------------------------------
// Glow ámbar que sigue al cursor en botones y días del calendario
// ---------------------------------------------------------------------------
if (finePointer) {
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as HTMLElement).closest?.('.btn, .day.has-ev') as HTMLElement | null;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}

if (import.meta.env.DEV) Object.assign(window, { __steps: steps, __stage: stage }); // solo para pruebas (scripts/shots.mjs)
booted = true;
window.removeEventListener('error', fallback);
