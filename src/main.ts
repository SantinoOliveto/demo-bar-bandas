import './styles/main.css';
import gsap from 'gsap';
import { HERO, PITCH, MESA, JOURNEY, MENU, GALLERY, TESTIMONIALS, FAQ, BAR, SOCIAL, MESSAGES, waLink, fmtPrice } from './config';
import { icon, LABEL } from './icons';
import { buildKeys, sample, lerp, TOUR, type Look, type StageState, type Mood } from './scene/path';
import { createSteps } from './steps';
import { createStageLight } from './scene/stageLight';
import { mountAgenda, TYPE_TINT } from './agenda/ui';
import { createShowsRepository } from './agenda/repository';

document.documentElement.classList.add('js');

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as T[];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const lite = matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const srcset = (name: string, widths = [480, 960, 1400]) => widths.map((w) => `${import.meta.env.BASE_URL}renders/${name}-${w}.webp ${w}w`).join(', ');
const two = (n: number) => String(n + 1).padStart(2, '0');
const lines = (ls: string[]) => ls.map((l) => `<span class="line"><span>${esc(l)}</span></span>`).join('');
/** lo que hace cada paso al entrar (se completa más abajo) */
let onStep = (_i: number) => {};

// ---------------------------------------------------------------------------
// Contenido desde config.ts
// ---------------------------------------------------------------------------
function render() {
  $('[data-hero]').innerHTML = `<div class="step__in hero__in">
    <p class="hero__brand" data-in><span>${esc(HERO.brand)}</span><i aria-hidden="true"></i>${esc(HERO.place)}</p>
    <h1 class="hero__title">${lines(HERO.title)}</h1>
    <p class="hero__text" data-in>${esc(HERO.text)}</p>
    <p class="hero__hint" aria-hidden="true" data-in><span></span>${finePointer ? 'Scrolleá' : 'Deslizá'}</p>
  </div>`;

  $('[data-pitch]').innerHTML = `<div class="step__in pitch__in">
    <p class="kicker" data-in>${esc(PITCH.label)}</p>
    <h2 class="pitch__title" data-in>${PITCH.title.map(esc).join('<br />')}</h2>
    <ol class="pitch__list">${PITCH.items.map((it, i) => `
      <li data-in><b class="pitch__n" aria-hidden="true">${two(i)}</b><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></li>`).join('')}
    </ol>
  </div>`;

  $('[data-mesa]').innerHTML = `<div class="step__in mesa__in">
    <p class="kicker" data-in>${esc(MESA.label)}</p>
    <h2 class="mesa__title" data-in>${MESA.title.map(esc).join('<br />')}</h2>
    <p class="mesa__text" data-in>${esc(MESA.text)}</p>
    <div class="mesa__ctas" data-in>
      <a class="btn btn--lg" href="${waLink(MESSAGES.general)}" target="_blank" rel="noopener">Reservar mesa<span class="btn__arr">${icon('arrow', 18)}</span></a>
      <a class="btn btn--sec" href="${waLink(MESSAGES.privado)}" target="_blank" rel="noopener">Consultar por un cumple o evento<span class="btn__arr">${icon('arrow', 16)}</span></a>
    </div>
  </div>`;

  $('[data-menu-bgs]').innerHTML = MENU.map((m, i) => `
    <div class="menu__bg${i === 0 ? ' is-active' : ''}"><img src="${import.meta.env.BASE_URL}renders/${m.bg}-480.webp" srcset="${srcset(m.bg, [480, 960])}" sizes="(max-width: 900px) 46vw, 32vw" alt="" decoding="async" /></div>`).join('');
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
      <div class="car__frame"><div class="car__pic" style="--rw:${rw};--rh:${rh}"><img src="${import.meta.env.BASE_URL}renders/${g.src}-960.webp" srcset="${srcset(g.src, g.ratio === '3/4' ? [480, 960] : undefined)}" sizes="(max-width: 820px) 92vw, 60vw" alt="${esc(g.alt)}" loading="lazy" decoding="async" /></div></div>
      <figcaption><b>${two(i)}</b>${esc(g.caption)}</figcaption>
    </figure>`;
  }).join('');
  $('[data-car-dots]').innerHTML = GALLERY.map(() => '<i></i>').join('');

  $('[data-quotes]').innerHTML = TESTIMONIALS.map((t, i) => `
    <figure class="quote${i ? '' : ' is-on'}" aria-hidden="${i ? 'true' : 'false'}"><blockquote><p>${esc(t.quote)}</p></blockquote><figcaption><b>${esc(t.who)}</b> · ${esc(t.where)}</figcaption></figure>`).join('');

  $('[data-faq]').innerHTML = FAQ.map((f) => `
    <details class="faq__item"><summary>${esc(f.q)}<i aria-hidden="true"></i></summary><div class="faq__answer"><p>${esc(f.a)}</p></div></details>`).join('');

  $$('[data-wa="general"]').forEach((a) => { (a as HTMLAnchorElement).href = waLink(MESSAGES.general); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); });
  const maps = $<HTMLAnchorElement>('[data-maps]'); maps.href = BAR.mapsUrl; maps.target = '_blank'; maps.rel = 'noopener';
  $('[data-hours]').textContent = BAR.hours;
  const nets: [string, string][] = [['instagram', SOCIAL.instagram], ['whatsapp', waLink(MESSAGES.general)], ...(['youtube', 'spotify', 'tiktok', 'facebook'] as const).map((k) => [k, SOCIAL[k]] as [string, string])];
  $('[data-social]').innerHTML = nets.filter(([, url]) => url).map(([k, url]) =>
    `<li><a class="btn btn--link" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${LABEL[k]} de Whiskey Resto Bar">${icon(k, 18)}<span>${LABEL[k]}</span></a></li>`).join('');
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
};
/** UI ↔ escena: un haz se orienta hacia el control activo (ver src/scene/stageLight.ts) */
const stageLight = createStageLight(stage, !reduced);
const stageEl = $('.stage');
let live = false;
let snapMood: Mood = { ...stage.mood };

// pósters de respaldo (sin 3D): se crean a demanda y se cruzan con fundido
const posters = $('[data-posters]');
const showPoster = (name: string) => {
  let p = $(`[data-poster="${name}"]`, posters);
  if (!p) {
    p = document.createElement('picture'); p.dataset.poster = name;
    p.innerHTML = `<img src="${import.meta.env.BASE_URL}renders/${name}-960.webp" srcset="${srcset(name, [480, 960])}" sizes="100vw" alt="" decoding="async" />`;
    posters.append(p);
  }
  if (p.classList.contains('is-active')) return;
  $$('[data-poster]', posters).forEach((x) => x.classList.toggle('is-active', x === p));
};

const paintStage = (time = 0) => {
  const s = sample(stage.keys, stage.y), b = stage.blend, m = stage.mood;
  m.dim = lerp(snapMood.dim, s.dim, b); m.blur = lerp(snapMood.blur, s.blur, b);
  m.beam = lerp(snapMood.beam, s.beam, b); m.cool = lerp(snapMood.cool, s.cool, b);
  stageEl.style.setProperty('--dim', m.dim.toFixed(3));
  stageEl.style.setProperty('--blur', m.blur.toFixed(3));
  if (!live) showPoster(s.nearest.poster);
  // sin mouse, los PAR barren solos
  if (!finePointer) { stage.aim.x = Math.sin(time * 0.35) * 0.6; stage.aim.y = Math.cos(time * 0.27) * 0.35; }
};

let tour: gsap.core.Tween | null = null;
const startTour = (from: number, to: number) => { tour = gsap.to(stage, { y: to, startAt: { y: from }, duration: 16, ease: 'none', yoyo: true, repeat: -1 }); };
/** Lleva la cámara al paso `to`. Si el paso tiene varios planos, después los recorre ida y vuelta. */
function aimStage(to: number, from: number, dur: number) {
  tour?.kill(); tour = null;
  const multi = stage.keys.filter((k) => Math.floor(k.y) === to).length > 1;
  const y = multi && from > to ? to + TOUR : to; // volviendo desde abajo, arranca por el último plano
  snapMood = { ...stage.mood };
  stage.cut++; stage.y = y; stage.blend = 0;
  gsap.to(stage, {
    blend: 1, duration: dur, ease: 'power3.inOut', overwrite: true,
    onComplete: () => { if (multi && !reduced) startTour(y, y === to ? to + TOUR : to); },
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
};

const inEls = (s: HTMLElement) => $$('[data-in]', s);
function transition(from: number, to: number) {
  const out = stepEls[from], inn = stepEls[to], dir = to > from ? 1 : -1;
  gsap.killTweensOf([out, inn, ...inEls(out), ...inEls(inn)]);
  if (reduced) {
    // crossfade sin movimiento (ni de texto ni de cámara)
    gsap.to(out, { autoAlpha: 0, duration: 0.3, onComplete: () => out.classList.remove('is-active') });
    inn.classList.add('is-active');
    gsap.set(inEls(inn), { clearProps: 'opacity,visibility,transform' });
    gsap.fromTo(inn, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, delay: 0.25 });
    aimStage(to, from, 0.01);
    return 700;
  }
  // 1) sale el texto (fade + leve desplazamiento) 2) la cámara viaja 3) entra el nuevo cuando la cámara llega
  aimStage(to, from, 0.95);
  gsap.to(out, {
    autoAlpha: 0, y: -26 * dir, duration: 0.32, ease: 'power2.in',
    onComplete: () => { out.classList.remove('is-active'); gsap.set(out, { y: 0 }); },
  });
  gsap.set(inn, { autoAlpha: 1, y: 0 });
  inn.classList.add('is-active');
  const kids = inEls(inn);
  gsap.set(kids, { autoAlpha: 0, y: 26 * dir });
  gsap.to(kids, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'expo.out', stagger: 0.06, delay: 0.52 });
  const ls = $$('.line > span', inn);
  if (ls.length) gsap.fromTo(ls, { yPercent: 110 }, { yPercent: 0, duration: 0.8, ease: 'expo.out', stagger: 0.08, delay: 0.45 });
  return 980;
}

const steps = createSteps(stepEls, transition, (i) => markStep(i));
dots.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-dot]'); if (b) steps.go(+b.dataset.dot!); });
// estado inicial (puede venir de un link directo, ej. #carta)
{
  const i = steps.index;
  stepEls.forEach((s, k) => { s.classList.toggle('is-active', k === i); gsap.set(s, { autoAlpha: k === i ? 1 : 0 }); });
  stage.y = i;
  if (stage.keys.filter((k) => Math.floor(k.y) === i).length > 1 && !reduced) startTour(i, i + TOUR);
  paintStage();
}

// ---------------------------------------------------------------------------
// Loader: espera fuentes + póster (máx. 2,5 s)
// ---------------------------------------------------------------------------
const bar = $('.loader__bar span');
const setP = (p: number) => bar.style.setProperty('--p', String(p));
setP(0.2);
Promise.race([
  Promise.all([document.fonts.ready.then(() => setP(0.6)), $<HTMLImageElement>('.stage__posters img').decode().catch(() => {})]),
  new Promise((r) => setTimeout(r, 2500)),
]).then(() => {
  setP(1);
  setTimeout(() => { document.documentElement.classList.add('is-loaded'); intro(); }, 300);
});
function intro() {
  if (reduced) return;
  const s = stepEls[steps.index];
  const ls = $$('.line > span', s);
  if (ls.length) gsap.fromTo(ls, { yPercent: 110 }, { yPercent: 0, duration: 1.4, ease: 'expo.out', stagger: 0.12 });
  gsap.fromTo(inEls(s), { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, delay: 0.4 });
}

// ---------------------------------------------------------------------------
// 3D en vivo (sin 3D con reduced motion o sin WebGL2: quedan los pósters)
// ---------------------------------------------------------------------------
if (reduced) {
  paintStage();
} else {
  gsap.ticker.add((time) => paintStage(time));
  if (finePointer) {
    window.addEventListener('pointermove', (e) => { stage.aim.x = (e.clientX / innerWidth) * 2 - 1; stage.aim.y = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  }
  const canvas = $<HTMLCanvasElement>('.stage__canvas');
  const hasGL = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  const start = () => import('./scene/hero')
    .then((m) => m.initHero(canvas, stage, lite))
    .then(() => requestAnimationFrame(() => { live = true; document.documentElement.classList.add('is-live'); }))
    .catch((e) => console.warn('3D no disponible, quedan los pósters.', e));
  if (hasGL && !location.search.includes('no3d')) { // ?no3d desactiva el 3D (útil para depurar)
    // El armado del escenario es trabajo pesado de CPU: arranca con la primera interacción (o a los 6 s)
    // para no competir con la carga. El póster es un render de la misma escena, así que el cambio no se nota.
    let started = false;
    const evs = ['pointermove', 'pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
    const go = () => { if (started) return; started = true; evs.forEach((e) => window.removeEventListener(e, go)); start(); };
    evs.forEach((e) => window.addEventListener(e, go, { passive: true, once: true }));
    setTimeout(go, 6000);
  }
}

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------
const agendaIndex = stepEls.findIndex((s) => s.id === 'agenda');
mountAgenda($('#agenda'), {
  repo: createShowsRepository(),
  lockScroll: (on) => steps.lock(on),
  reveal: () => steps.go(agendaIndex),
  // al abrir una noche, los haces del fondo toman el color del tipo de evento
  onOpen: (shows) => { stage.tint = shows ? { color: TYPE_TINT[shows[0].tipo], k: 1 } : { ...stage.tint, k: 0 }; },
});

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
    ind.style.transform = across ? `translateX(${t.offsetLeft - tabsBox.scrollLeft}px)` : `translateY(${t.offsetTop}px)`;
    ind.style.width = across ? `${t.offsetWidth}px` : '';
    ind.style.height = across ? '' : `${t.offsetHeight}px`;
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
    gsap.fromTo($$('h3, .menu__note, .menu__item', panels[i]), { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05 });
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
  onStep = (i) => {
    onScreen = stepEls[i] === root; sync();
    // reposo del haz: sobre el logo en el footer; en touch, sobre el CTA principal de los pasos que lo tienen
    const id = stepEls[i].id;
    const el = id === 'datos' ? $('[data-light-rest]') : !finePointer && (id === 'mesa' || id === 'reservar') ? $(`#${id} .btn:not(.btn--sec)`) : null;
    stageLight.rest(null);
    if (el) setTimeout(() => steps.index === i && stageLight.rest(el, { soft: id === 'datos' }), 700);
  };
}
markStep(steps.index);

// botones: :active inmediato en iOS (sin esto Safari no pinta el estado presionado al tocar)
document.addEventListener('touchstart', () => {}, { passive: true });
// cualquier botón activo (hover, foco por teclado o toque) atrae un haz del escenario;
// en la ficha de la agenda y en el footer el efecto es más discreto (la escena está atenuada)
{
  const btnOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.('.btn') as HTMLElement | null;
  const soft = (b: Element) => !!b.closest('.sheet, .step--datos');
  document.addEventListener('pointerover', (e) => { const b = btnOf(e.target); if (b && e.pointerType === 'mouse') stageLight.focusOn(b, { soft: soft(b) }); });
  document.addEventListener('pointerout', (e) => { const b = btnOf(e.target); if (b && !b.contains(e.relatedTarget as Node)) stageLight.release(b); });
  document.addEventListener('pointerdown', (e) => {
    const b = btnOf(e.target); if (!b) return;
    stageLight.focusOn(b, { soft: soft(b) });
    if (e.pointerType !== 'mouse') setTimeout(() => stageLight.release(b), 900); // en touch se ve y vuelve
  });
  document.addEventListener('focusin', (e) => { const b = btnOf(e.target); if (b?.matches(':focus-visible')) stageLight.focusOn(b, { soft: soft(b) }); });
  document.addEventListener('focusout', (e) => { const b = btnOf(e.target); if (b) stageLight.release(b); });
}

// ---------------------------------------------------------------------------
// Glow ámbar que sigue al cursor en botones y días del calendario
// ---------------------------------------------------------------------------
if (finePointer) {
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as HTMLElement).closest?.('.btn, .day.has-ev') as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}

if (import.meta.env.DEV) (window as any).__steps = steps; // solo para pruebas (scripts/shots.mjs)
