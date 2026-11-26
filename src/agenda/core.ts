// Agenda: tipos y lógica pura (sin DOM ni imports). La usan el repositorio, la UI y scripts/check-agenda.ts.

export const TZ = 'America/Argentina/Buenos_Aires';

export type EventType = 'musica-en-vivo' | 'stand-up' | 'festival' | 'teatro' | 'cultural';
export type ShowStatus = 'publicado' | 'borrador' | 'cancelado';
export type TicketStatus = 'disponible' | 'ultimas' | 'agotado' | 'gratis';

export interface Photo { url: string; alt: string }
export interface Links { instagram?: string; spotify?: string; youtube?: string; tiktok?: string; facebook?: string; soundcloud?: string; bandcamp?: string; web?: string }

/** Quien sube al escenario: banda, comediante, elenco, organizador… */
export interface Band {
  nombre: string;
  rol: string;
  genero?: string;
  origen?: string;
  descripcion?: string;
  fotos: Photo[];
  links?: Links;
}

export interface Ticketing {
  /** ARS. 0 si es gratis */
  precio: number;
  estado: TicketStatus;
  /** link a la boletería; sin url no se muestra "Comprar entrada" */
  url?: string;
}

export interface Show {
  id: string;
  /** ISO 8601 con offset de Buenos Aires, ej. 2026-11-27T22:00:00-03:00 */
  fecha: string;
  tipo: EventType;
  estado: ShowStatus;
  titulo: string;
  descripcion?: string;
  /** en el orden en que suben */
  participantes: Band[];
  entrada: Ticketing;
}

export const TYPE_LABEL: Record<EventType, string> = {
  'musica-en-vivo': 'Música en vivo',
  'stand-up': 'Stand-up',
  teatro: 'Teatro',
  festival: 'Festival',
  cultural: 'Cultural',
};
export const TICKET_LABEL: Record<TicketStatus, string> = {
  disponible: 'Hay entradas',
  ultimas: 'Últimas entradas',
  agotado: 'Agotado',
  gratis: 'Gratis',
};

const TYPES = Object.keys(TYPE_LABEL);
const STATUSES = ['publicado', 'borrador', 'cancelado'];
const TICKETS = Object.keys(TICKET_LABEL);
const LINK_KEYS = ['instagram', 'spotify', 'youtube', 'tiktok', 'facebook', 'soundcloud', 'bandcamp', 'web'];
const isStr = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const isUrl = (x: unknown) => isStr(x) && /^(https?:\/\/|\/)/.test(x);

/** Validación simple al cargar. Devuelve el show o el motivo por el que se descarta. */
export function validateShow(x: unknown): { ok: true; show: Show } | { ok: false; error: string } {
  const s = x as Show;
  const id = isStr(s?.id) ? s.id : '(sin id)';
  const fail = (m: string) => ({ ok: false as const, error: `${id}: ${m}` });
  if (!s || typeof s !== 'object') return fail('no es un objeto');
  if (!isStr(s.id)) return fail('falta id');
  if (!isStr(s.fecha) || Number.isNaN(Date.parse(s.fecha)) || !/[+-]\d\d:\d\d$|Z$/.test(s.fecha)) return fail('fecha inválida (ISO con zona)');
  if (!TYPES.includes(s.tipo)) return fail(`tipo desconocido "${s.tipo}"`);
  if (!STATUSES.includes(s.estado)) return fail(`estado desconocido "${s.estado}"`);
  if (!isStr(s.titulo)) return fail('falta título');
  if (!Array.isArray(s.participantes) || !s.participantes.length) return fail('sin participantes');
  for (const p of s.participantes) {
    if (!isStr(p?.nombre) || !isStr(p?.rol)) return fail('participante sin nombre o rol');
    if (!Array.isArray(p.fotos) || p.fotos.some((f) => !isUrl(f?.url) || typeof f.alt !== 'string')) return fail(`fotos inválidas en ${p.nombre}`);
    if (p.links && Object.entries(p.links).some(([k, v]) => !LINK_KEYS.includes(k) || !isUrl(v))) return fail(`links inválidos en ${p.nombre}`);
  }
  const e = s.entrada;
  if (!e || typeof e.precio !== 'number' || e.precio < 0 || !TICKETS.includes(e.estado)) return fail('entrada inválida');
  if (e.url !== undefined && !isUrl(e.url)) return fail('url de boletería inválida');
  return { ok: true, show: s };
}

// ---------- fechas (siempre en hora de Buenos Aires, sin importar dónde esté el visitante) ----------
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** "2026-11-27" del día en Buenos Aires */
export const dayKey = (d: Date | string) => dayFmt.format(typeof d === 'string' ? new Date(d) : d);

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Fecha ISO a `offsetDays` de hoy (en Buenos Aires) a la hora `time` ("22:00").
 * shortcut: offset fijo -03:00 (Argentina no usa horario de verano desde 2009); si vuelve, calcular el offset con Intl.
 */
export function relativeISO(offsetDays: number, time: string, now = new Date()) {
  const [y, m, d] = dayKey(now).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}T${time}:00-03:00`;
}

// ---------- .ics ----------
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Archivo de calendario para un show. shortcut: duración fija de 3 h y sin plegado de líneas largas (los clientes comunes lo aceptan). */
export function toICS(s: Show, location: string, now = new Date()) {
  const start = new Date(s.fecha);
  const end = new Date(start.getTime() + 3 * 3600e3);
  const who = s.participantes.map((p) => p.nombre).join(', ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Whiskey//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${s.id}@whiskey-castelar`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(`${s.titulo} en Whiskey`)}`,
    `LOCATION:${icsText(location)}`,
    `DESCRIPTION:${icsText(`${TYPE_LABEL[s.tipo]}. ${who}.${s.descripcion ? ' ' + s.descripcion : ''}`)}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
