// Acceso a los datos de la agenda. La UI solo conoce la interfaz ShowsRepository.
// Hoy: LocalShowsRepository (JSON de ejemplo). Mañana: HttpShowsRepository apuntando a VITE_SHOWS_API_URL.
import { validateShow, relativeISO, type Show } from './core';

export interface DateRange { from: Date; to: Date }

export interface ShowsRepository {
  /** Shows publicados entre from (incl.) y to (excl.), ordenados por fecha */
  getShows(range: DateRange): Promise<Show[]>;
  getShow(id: string): Promise<Show | null>;
}

/** Valida cada ítem y descarta (con aviso en consola) los que no cumplen el esquema o no están publicados. */
function clean(raw: unknown): Show[] {
  if (!Array.isArray(raw)) throw new Error('La agenda no es una lista');
  const out: Show[] = [];
  for (const item of raw) {
    const r = validateShow(item);
    if (!r.ok) { console.warn('[agenda] show descartado →', r.error); continue; }
    if (r.show.estado === 'publicado') out.push(r.show);
  }
  return out.sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
}
const inRange = (s: Show, { from, to }: DateRange) => { const t = Date.parse(s.fecha); return t >= from.getTime() && t < to.getTime(); };

/** El JSON local nombra las fotos relativas a public/ ("renders/x.webp"): se resuelven a una URL absoluta contra
 *  BASE_URL y la página (BASE_URL es "./" en el build, para que funcione servido desde cualquier ruta) */
const asset = (u: unknown) => (typeof u === 'string' && u && !/^([a-z]+:)?\/\//i.test(u) && !u.startsWith('/') ? new URL(import.meta.env.BASE_URL + u, document.baseURI).href : u);
function withAssets(s: Record<string, unknown>) {
  const ps = s.participantes;
  if (Array.isArray(ps)) for (const p of ps) if (Array.isArray(p?.fotos)) for (const f of p.fotos) if (f) f.url = asset(f.url);
  return s;
}

/**
 * Lee public/data/shows.example.json. Para que la demo no quede vieja, cada ítem puede traer
 * `offsetDias` + `hora` en lugar de `fecha`, y se convierte a una fecha relativa a hoy.
 */
export function createLocalShowsRepository(url = `${import.meta.env.BASE_URL}data/shows.example.json`): ShowsRepository {
  let all: Promise<Show[]> | null = null;
  const load = () => (all ??= fetch(url)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((items: Record<string, unknown>[]) => clean(items.map(({ offsetDias, hora, ...s }) =>
      withAssets(typeof offsetDias === 'number' && typeof hora === 'string' ? { ...s, fecha: relativeISO(offsetDias, hora) } : s))))
    .catch((e) => { all = null; throw e; })); // permitir reintentar
  return {
    getShows: async (range) => (await load()).filter((s) => inRange(s, range)),
    getShow: async (id) => (await load()).find((s) => s.id === id) ?? null,
  };
}

/**
 * Adaptador para una API REST futura (stub: listo para usar, sin backend detrás todavía).
 *   GET {base}/shows?from=<ISO>&to=<ISO>  → Show[]
 *   GET {base}/shows/{id}                 → Show | 404
 */
export function createHttpShowsRepository(base: string): ShowsRepository {
  const get = async (path: string) => {
    const r = await fetch(base.replace(/\/$/, '') + path, { headers: { Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  return {
    getShows: async ({ from, to }) => clean(await get(`/shows?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`)),
    getShow: async (id) => { const raw = await get(`/shows/${encodeURIComponent(id)}`); return raw ? clean([raw])[0] ?? null : null; },
  };
}

/** Con VITE_SHOWS_API_URL definida (ver .env.example) usa la API; si no, el JSON de ejemplo. */
export const createShowsRepository = (): ShowsRepository => {
  const api = import.meta.env.VITE_SHOWS_API_URL as string | undefined;
  return api ? createHttpShowsRepository(api) : createLocalShowsRepository();
};
