// Agenda: calendario mensual + filtros + ficha de la noche (panel lateral / bottom sheet).
// Solo habla con ShowsRepository; no sabe de dónde vienen los datos.
import { TZ, TYPE_LABEL, TICKET_LABEL, dayKey, toICS, type Show, type EventType } from './core';
import type { ShowsRepository } from './repository';
import { BAR, MESSAGES, waLink, fmtPrice } from '../config';
import { icon, LABEL } from '../icons';

/** ícono del tipo de evento (decorativo: el nombre del tipo siempre está en el texto o en el aria-label del control) */
const typeIco = (tipo: string, size: number) => icon(tipo, size, `ico--type ico--${tipo}`);
/** marcas de una celda: hasta dos íconos (uno por tipo) y "+N" si hay más shows ese día */
const marks = (ev: Show[]) => {
  const types = [...new Set(ev.map((s) => s.tipo))].slice(0, 2);
  const more = ev.length - types.length;
  return types.map((t) => typeIco(t, 14)).join('') + (more > 0 ? `<span class="day__more">+${more}</span>` : '');
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-AR', { timeZone: TZ, ...o });
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hour12: false });
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fShortDay = fmt({ weekday: 'short' });
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const time = (s: Show) => fTime.format(new Date(s.fecha));
const pad = (n: number) => String(n).padStart(2, '0');
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/** Foto de respaldo por tipo (renders de la serie) cuando el show no trae ninguna */
const FALLBACK: Record<EventType, string> = { 'musica-en-vivo': `${import.meta.env.BASE_URL}renders/guitar-960.webp`, 'stand-up': `${import.meta.env.BASE_URL}renders/mic-960.webp`, teatro: `${import.meta.env.BASE_URL}renders/stage-wide-960.webp`, festival: `${import.meta.env.BASE_URL}renders/drums-960.webp`, cultural: `${import.meta.env.BASE_URL}renders/cymbal-960.webp` };
/** Color de los haces del escenario cuando se abre un evento de cada tipo */
export const TYPE_TINT: Record<EventType, number> = { 'musica-en-vivo': 0xffa040, 'stand-up': 0xe8eeff, teatro: 0xff6a3a, festival: 0xffc25a, cultural: 0xa8d4ff };

interface Opts {
  repo: ShowsRepository;
  /** se llama al abrir (con los shows de la noche) y al cerrar (null) */
  onOpen?: (shows: Show[] | null) => void;
  /** bloquea la navegación por pasos mientras la ficha está abierta */
  lockScroll: (lock: boolean) => void;
  /** lleva la agenda a pantalla (link directo #show=…) */
  reveal?: () => void;
}

export function mountAgenda(root: HTMLElement, { repo, onOpen, lockScroll, reveal }: Opts) {
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const title = $('[data-cal-title]'), grid = $('[data-cal-grid]'), status = $('[data-cal-status]'), list = $('[data-cal-list]');
  const typesBox = $('[data-cal-types]'), genresBox = $('[data-cal-genres]');
  const sheet = document.querySelector('[data-sheet]') as HTMLElement;
  const panel = sheet.querySelector('[role="dialog"]') as HTMLElement;
  const body = sheet.querySelector('[data-sheet-body]') as HTMLElement;

  const [ty, tm, td] = dayKey(new Date()).split('-').map(Number);
  const today = key(ty, tm - 1, td);
  let view = { y: ty, m: tm - 1 };
  let shows: Show[] = [];
  let type: EventType | 'todo' = 'todo';
  let genre = 'todos';
  let focusDay = today;
  let selDay = '';
  let lastFocus: HTMLElement | null = null;
  let loadId = 0;

  // ---------- filtros: pestañas con un haz que se desliza a la activa ----------
  const BEAM = '<span class="tabs__beam" aria-hidden="true"></span>';
  const beam = (box: HTMLElement, animate: boolean) => {
    const on = box.querySelector<HTMLElement>('[aria-pressed="true"]'), b = box.querySelector<HTMLElement>('.tabs__beam');
    if (!on || !b) return;
    if (!animate) b.style.transition = 'none';
    b.style.transform = `translateX(${on.offsetLeft}px) scaleX(${on.offsetWidth / 100})`; // base de 100 px: solo transform
    if (!animate) { void b.offsetWidth; b.style.transition = ''; }
    if (animate) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const chip = (val: string, label: string, on: boolean, data: string) =>
    `<button type="button" class="btn btn--tab" data-${data}="${esc(val)}" aria-pressed="${on}">${data === 'type' && val !== 'todo' ? typeIco(val, 16) : '<i class="mk mk--led" aria-hidden="true"></i>'}${esc(label)}</button>`;
  const renderTypes = () => {
    typesBox.innerHTML = chip('todo', 'Todo', type === 'todo', 'type') + (Object.keys(TYPE_LABEL) as EventType[]).map((t) => chip(t, TYPE_LABEL[t], type === t, 'type')).join('') + BEAM;
    beam(typesBox, false);
  };
  const renderGenres = () => {
    const gs = [...new Set(shows.filter((s) => s.tipo === 'musica-en-vivo').flatMap((s) => s.participantes.map((p) => p.genero).filter(Boolean) as string[]))].sort();
    genresBox.hidden = type !== 'musica-en-vivo' || gs.length < 2;
    genresBox.innerHTML = chip('todos', 'Todos los géneros', genre === 'todos', 'genre') + gs.map((g) => chip(g, g, genre === g, 'genre')).join('') + BEAM;
    requestAnimationFrame(() => beam(genresBox, false));
  };
  /** marca la pestaña activa sin volver a dibujar el grupo, así el haz se desliza hasta ella */
  const press = (box: HTMLElement, sel: string) => {
    box.querySelectorAll<HTMLElement>('.btn--tab').forEach((b) => b.setAttribute('aria-pressed', String(b.matches(sel))));
    beam(box, true);
  };
  const visible = () => shows.filter((s) => (type === 'todo' || s.tipo === type) && (genre === 'todos' || s.participantes.some((p) => p.genero === genre)));
  typesBox.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-type]'); if (!b) return;
    type = b.dataset.type as EventType | 'todo'; genre = 'todos';
    press(typesBox, `[data-type="${CSS.escape(type)}"]`); renderGenres(); paint();
  });
  genresBox.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-genre]'); if (!b) return;
    genre = b.dataset.genre!; press(genresBox, `[data-genre="${CSS.escape(genre)}"]`); paint();
  });

  // ---------- grilla del mes ----------
  const byDay = () => {
    const map = new Map<string, Show[]>();
    for (const s of visible()) { const k = dayKey(s.fecha); map.set(k, [...(map.get(k) ?? []), s]); }
    return map;
  };
  function paint() {
    const { y, m } = view;
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // lunes = 0
    const map = byDay();
    title.innerHTML = `${cap(MONTHS[m])} <small>${y}</small>`;
    if (!focusDay.startsWith(`${y}-${pad(m + 1)}`)) {
      const first = [...map.keys()].filter((k) => k.startsWith(`${y}-${pad(m + 1)}`)).sort()[0];
      focusDay = today.startsWith(`${y}-${pad(m + 1)}`) ? today : first ?? key(y, m, 1);
    }
    const cells: string[] = [];
    for (let i = 0; i < lead; i++) cells.push('<div role="gridcell" class="day day--pad"></div>');
    for (let d = 1; d <= days; d++) {
      const k = key(y, m, d), ev = map.get(k) ?? [];
      const date = new Date(`${k}T12:00:00-03:00`);
      // el nombre accesible empieza con lo que se ve en la celda (número, banda, +N), así el control por voz lo encuentra
      const seen = ev.length ? `${d} ${ev[0].participantes[0].nombre}${ev.length > 1 ? ` +${ev.length - 1}` : ''}, ` : '';
      const label = `${seen}${fLong.format(date)}${k === today ? ', hoy' : ''}${ev.length ? `: ${ev.map((s) => `${s.titulo} (${TYPE_LABEL[s.tipo]}, ${time(s)})`).join('; ')}` : ', sin shows'}`;
      cells.push(`<div role="gridcell"><button type="button" class="day${k === selDay ? ' is-sel' : ''}${ev.length ? ' has-ev' : ''}${k === today ? ' is-today' : ''}${k < today ? ' is-past' : ''}" data-day="${k}" tabindex="${k === focusDay ? 0 : -1}" aria-label="${esc(label)}"${ev.length ? '' : ' aria-disabled="true"'}>
        <span class="day__n">${d}</span>
        ${ev.length ? `<span class="day__mk" aria-hidden="true">${marks(ev)}</span><span class="day__t" aria-hidden="true">${esc(ev[0].participantes[0].nombre)}${ev.length > 1 ? ` <em>+${ev.length - 1}</em>` : ''}</span>` : ''}
      </button></div>`);
    }
    while (cells.length % 7) cells.push('<div role="gridcell" class="day day--pad"></div>');
    const rows: string[] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(`<div role="row">${cells.slice(i, i + 7).join('')}</div>`);
    grid.innerHTML = rows.join('');

    // lista del mes (atajo rápido en mobile y para lectores de pantalla)
    const month = [...map.entries()].filter(([k]) => k.startsWith(`${y}-${pad(m + 1)}`)).sort(([a], [b]) => a.localeCompare(b));
    list.innerHTML = month.flatMap(([k, ev]) => ev.map((s) => `
      <li><button type="button" class="row${k < today ? ' is-past' : ''}" data-day="${k}" data-show="${esc(s.id)}">
        <span class="row__d"><b>${Number(k.slice(8))}</b>${esc(fShortDay.format(new Date(s.fecha)).replace('.', ''))}</span>
        <span class="row__main"><span class="row__t">${esc(s.titulo)}</span><span class="row__meta">${typeIco(s.tipo, 14)}${esc(TYPE_LABEL[s.tipo])} · ${time(s)} h${s.entrada.estado === 'agotado' || s.entrada.estado === 'ultimas' ? ` · <em>${TICKET_LABEL[s.entrada.estado]}</em>` : ''}</span></span>
        <span class="row__go" aria-hidden="true">→</span>
      </button></li>`)).join('');
    if (!loading && !error) {
      status.innerHTML = month.length ? '' : `<p>${type === 'todo' ? `Todavía no hay nada cargado para ${MONTHS[m]}.` : `No hay ${TYPE_LABEL[type as EventType].toLowerCase()} en ${MONTHS[m]}.`}</p>${type !== 'todo' ? '<button type="button" class="link" data-clear>Ver todo</button>' : ''}`;
    }
  }

  // ---------- carga (con estados) ----------
  let loading = false, error = false;
  async function load() {
    const id = ++loadId;
    loading = true; error = false; root.classList.add('is-loading');
    status.innerHTML = '<p>Cargando la agenda…</p>';
    try {
      // se piden dos meses hacia adelante desde el mes visible para tener el próximo listo
      const from = new Date(`${key(view.y, view.m, 1)}T00:00:00-03:00`);
      const to = new Date(Date.UTC(view.y, view.m + 2, 1, 3));
      const got = await repo.getShows({ from, to });
      if (id !== loadId) return;
      const seen = new Set(shows.map((s) => s.id));
      shows = [...shows, ...got.filter((s) => !seen.has(s.id))].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
      loading = false; status.innerHTML = '';
    } catch (e) {
      if (id !== loadId) return;
      console.error('[agenda]', e);
      loading = false; error = true;
      status.innerHTML = `<p>No pudimos cargar la agenda. Probá de nuevo o preguntanos por WhatsApp.</p><button type="button" class="link" data-retry>Reintentar</button> <a class="link" href="${waLink(MESSAGES.general)}" target="_blank" rel="noopener">Escribir por WhatsApp</a>`;
    }
    root.classList.remove('is-loading');
    renderGenres(); paint();
  }
  status.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-retry]')) load();
    if (t.closest('[data-clear]')) { type = 'todo'; genre = 'todos'; renderTypes(); renderGenres(); paint(); }
  });

  const go = (d: number) => {
    view = { y: view.y + Math.floor((view.m + d) / 12), m: (((view.m + d) % 12) + 12) % 12 };
    root.dataset.dir = d > 0 ? 'next' : 'prev';
    paint(); load();
  };
  $('[data-cal-prev]').addEventListener('click', () => go(-1));
  $('[data-cal-next]').addEventListener('click', () => go(1));

  // gesto: deslizar a los costados cambia de mes
  let sx = 0, sy = 0;
  grid.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; }, { passive: true });
  grid.addEventListener('pointerup', (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });

  // teclado: flechas por día y semana, Inicio/Fin, RePág/AvPág cambia de mes
  grid.addEventListener('keydown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-day]'); if (!b) return;
    const [y, m, d] = b.dataset.day!.split('-').map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    let nd = step ? d + step : e.key === 'Home' ? 1 : e.key === 'End' ? days : 0;
    if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); go(e.key === 'PageDown' ? 1 : -1); grid.querySelector<HTMLElement>('[tabindex="0"]')?.focus(); return; }
    if (!nd) return;
    e.preventDefault();
    if (nd < 1 || nd > days) { const dir = nd < 1 ? -1 : 1; go(dir); nd = dir < 0 ? new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate() + nd : nd - days; }
    focusDay = key(view.y, view.m, nd);
    grid.querySelectorAll<HTMLElement>('[data-day]').forEach((x) => (x.tabIndex = x.dataset.day === focusDay ? 0 : -1));
    grid.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
  });
  const pick = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-day]');
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    focusDay = b.dataset.day!;
    open(focusDay, b, b.dataset.show);
  };
  grid.addEventListener('click', pick);
  list.addEventListener('click', pick);

  // ---------- ficha de la noche ----------
  const photo = (s: Show) => s.participantes.flatMap((p) => p.fotos)[0] ?? { url: FALLBACK[s.tipo], alt: '' };
  const actions = (s: Show) => {
    const when = fLong.format(new Date(s.fecha));
    const buy = s.entrada.url && s.entrada.estado !== 'agotado' && s.entrada.estado !== 'gratis'
      ? `<a class="btn" href="${esc(s.entrada.url)}" target="_blank" rel="noopener">Comprar entrada<span class="btn__arr">${icon('ticket', 18)}</span></a>` : '';
    return `<div class="night__actions">
      ${buy}
      <a class="btn ${buy ? 'btn--sec' : ''}" href="${waLink(MESSAGES.show(s.titulo, when, time(s)))}" target="_blank" rel="noopener">Reservar mesa<span class="btn__arr">${icon('whatsapp', 18)}</span></a>
      <button type="button" class="btn btn--sec" data-ics="${esc(s.id)}">Agregar a mi calendario<span class="btn__arr">${icon('calendar', 16)}</span></button>
    </div>`;
  };
  const people = (s: Show) => `
    <ol class="night__people">${s.participantes.map((p, i) => `
      <li>
        ${s.participantes.length > 1 ? `<span class="night__ord" aria-hidden="true">${i + 1}</span>` : ''}
        <div>
          <h4>${esc(p.nombre)}</h4>
          <p class="night__meta">${[p.rol, p.genero, p.origen && `de ${p.origen}`].filter(Boolean).map((x) => esc(x!)).join(' · ')}</p>
          ${p.descripcion ? `<p>${esc(p.descripcion)}</p>` : ''}
          ${p.links ? `<ul class="night__links">${Object.entries(p.links).filter(([, u]) => u).map(([k, u]) => `<li><a class="btn btn--link" href="${esc(u!)}" target="_blank" rel="noopener" aria-label="${LABEL[k]} de ${esc(p.nombre)}">${icon(k, 18)}<span>${LABEL[k]}</span></a></li>`).join('')}</ul>` : ''}
        </div>
      </li>`).join('')}
    </ol>`;
  const article = (s: Show, i: number, n: number) => {
    const ph = photo(s);
    const thumbs = s.participantes.flatMap((p) => p.fotos);
    return `<article class="night night--${s.tipo}" id="night-${esc(s.id)}" aria-labelledby="${n > 1 ? `nt-${esc(s.id)}` : 'sheet-title'}">
      <figure class="night__photo"><img src="${esc(ph.url)}" alt="${esc(ph.alt)}" data-main decoding="async" />
        <figcaption>${typeIco(s.tipo, 16)}${TYPE_LABEL[s.tipo]}</figcaption></figure>
      ${thumbs.length > 1 ? `<div class="night__thumbs" role="group" aria-label="Más fotos">${thumbs.map((f, k) => `<button type="button" data-photo="${esc(f.url)}" data-alt="${esc(f.alt)}" aria-pressed="${k === 0}"><img src="${esc(f.url)}" alt="" loading="lazy" /><span class="sr-only">Ver foto: ${esc(f.alt)}</span></button>`).join('')}</div>` : ''}
      ${n > 1 ? `<p class="night__step">${i + 1} de ${n} · ${time(s)} h</p><h3 id="nt-${esc(s.id)}">${esc(s.titulo)}</h3>` : ''}
      <dl class="night__facts">
        <div><dt>Hora</dt><dd>${time(s)} h</dd></div>
        <div><dt>Entrada</dt><dd>${s.entrada.estado === 'gratis' ? 'Gratis' : fmtPrice(s.entrada.precio)}</dd></div>
        <div><dt>Estado</dt><dd><span class="pill pill--${s.entrada.estado}">${TICKET_LABEL[s.entrada.estado]}</span></dd></div>
      </dl>
      ${s.descripcion ? `<p class="night__desc">${esc(s.descripcion)}</p>` : ''}
      ${s.participantes.length > 1 ? '<p class="eyebrow">Orden de la noche</p>' : ''}
      ${people(s)}
      ${actions(s)}
    </article>`;
  };

  function open(day: string, from?: HTMLElement, showId?: string) {
    const ev = byDay().get(day) ?? shows.filter((s) => dayKey(s.fecha) === day);
    if (!ev.length) return;
    lastFocus = from ?? (document.activeElement as HTMLElement);
    selDay = day;
    grid.querySelectorAll('.day').forEach((d) => d.classList.toggle('is-sel', (d as HTMLElement).dataset.day === day));
    const date = cap(fLong.format(new Date(ev[0].fecha)));
    body.innerHTML = `
      <header class="sheet__head">
        <p class="eyebrow">${date}</p>
        <h2 id="sheet-title">${ev.length > 1 ? `${ev.length} funciones esta noche` : esc(ev[0].titulo)}</h2>
        ${ev.length > 1 ? `<ol class="sheet__order">${ev.map((s) => `<li><b>${time(s)}</b>${esc(s.titulo)} <span>· ${TYPE_LABEL[s.tipo]}</span></li>`).join('')}</ol>` : ''}
      </header>
      ${ev.map((s, i) => article(s, i, ev.length)).join('')}
      <p class="sheet__where">${esc(BAR.name)} · ${esc(BAR.address)}</p>`;
    sheet.hidden = false;
    document.documentElement.classList.add('has-sheet');
    ['#main', 'header.nav', '.dots'].forEach((s) => document.querySelector(s)?.setAttribute('inert', ''));
    lockScroll(true);
    requestAnimationFrame(() => sheet.classList.add('is-open'));
    panel.scrollTop = 0;
    const target = showId && ev.length > 1 ? body.querySelector<HTMLElement>(`#night-${CSS.escape(showId)}`) : null;
    if (target) target.scrollIntoView({ block: 'start' });
    (sheet.querySelector('.sheet__close') as HTMLElement).focus();
    history.replaceState(null, '', `#show=${encodeURIComponent(showId ?? ev[0].id)}`);
    onOpen?.(ev);
  }
  function close() {
    if (sheet.hidden) return;
    sheet.classList.remove('is-open');
    panel.style.transform = '';
    selDay = '';
    grid.querySelectorAll('.is-sel').forEach((d) => d.classList.remove('is-sel'));
    document.documentElement.classList.remove('has-sheet');
    ['#main', 'header.nav', '.dots'].forEach((s) => document.querySelector(s)?.removeAttribute('inert'));
    lockScroll(false);
    const done = () => { sheet.hidden = true; };
    matchMedia('(prefers-reduced-motion: reduce)').matches ? done() : setTimeout(done, 450);
    history.replaceState(null, '', location.pathname + location.search);
    onOpen?.(null);
    lastFocus?.focus({ preventScroll: true });
  }
  sheet.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-sheet-close]')) return close();
    const th = t.closest<HTMLButtonElement>('[data-photo]');
    if (th) {
      const art = th.closest('.night')!;
      const img = art.querySelector<HTMLImageElement>('[data-main]')!;
      img.src = th.dataset.photo!; img.alt = th.dataset.alt!;
      art.querySelectorAll('[data-photo]').forEach((x) => x.setAttribute('aria-pressed', String(x === th)));
    }
    const ic = t.closest<HTMLButtonElement>('[data-ics]');
    if (ic) {
      const s = shows.find((x) => x.id === ic.dataset.ics); if (!s) return;
      const url = URL.createObjectURL(new Blob([toICS(s, `${BAR.name}, ${BAR.address}`)], { type: 'text/calendar;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `whiskey-${s.id}.ics` });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  });
  // bottom sheet: arrastrar hacia abajo desde la manija (o con la ficha arriba de todo) la cierra
  let drag: { y: number; t: number } | null = null;
  panel.addEventListener('touchstart', (e) => {
    const onGrip = (e.target as HTMLElement).closest('[data-sheet-grip], .sheet__head');
    drag = matchMedia('(max-width: 760px)').matches && (onGrip || panel.scrollTop <= 0) ? { y: e.touches[0].clientY, t: performance.now() } : null;
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const dy = e.touches[0].clientY - drag.y;
    if (dy <= 0) { panel.style.transform = ''; return; }
    if (e.cancelable) e.preventDefault();
    panel.style.transition = 'none';
    panel.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  panel.addEventListener('touchend', (e) => {
    if (!drag) return;
    const dy = e.changedTouches[0].clientY - drag.y, v = dy / (performance.now() - drag.t);
    panel.style.transition = '';
    drag = null;
    if (dy > 120 || v > 0.6) close(); else panel.style.transform = '';
  }, { passive: true });

  // Esc cierra; Tab queda atrapado dentro de la ficha
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // ---------- link directo: #show=<id> ----------
  async function fromHash() {
    const m = location.hash.match(/^#show=(.+)$/); if (!m) return;
    const s = await repo.getShow(decodeURIComponent(m[1])).catch(() => null);
    if (!s) return;
    const [y, mo] = dayKey(s.fecha).split('-').map(Number);
    if (!shows.some((x) => x.id === s.id)) shows = [...shows, s].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    view = { y, m: mo - 1 }; focusDay = dayKey(s.fecha);
    type = 'todo'; genre = 'todos'; renderTypes(); renderGenres(); paint();
    reveal?.();
    open(focusDay, grid.querySelector<HTMLElement>(`[data-day="${focusDay}"]`) ?? undefined, s.id);
  }
  window.addEventListener('hashchange', fromHash);

  renderTypes();
  paint();
  // el haz se ubica de nuevo cuando cargan las fuentes o cambia el ancho
  const rebeam = () => { beam(typesBox, false); if (!genresBox.hidden) beam(genresBox, false); };
  document.fonts.ready.then(rebeam);
  new ResizeObserver(rebeam).observe(typesBox);
  load().then(fromHash);
  return { close };
}
