// Self-check de la lógica pura de la agenda: `npm run check:agenda` (Node 22.18+ corre TypeScript directo).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateShow, relativeISO, dayKey, toICS, barStatus } from '../src/agenda/core.ts';

const now = new Date('2026-11-25T23:30:00-03:00'); // de noche en BA: en UTC ya es otro día
{ // estado del footer: jueves a sábado de 20 a 3 (el 26/11/2026 es jueves)
  const sch = { days: [4, 5, 6], open: 20, close: 3 };
  const at = (iso: string) => barStatus(sch, new Date(iso)).text;
  assert.equal(at('2026-11-26T19:59:00-03:00'), 'Hoy abrimos a las 20');
  assert.equal(at('2026-11-26T20:00:00-03:00'), 'Abierto ahora');
  assert.equal(at('2026-11-27T02:30:00-03:00'), 'Abierto ahora'); // madrugada del viernes, sigue el jueves
  assert.equal(at('2026-11-29T02:59:00-03:00'), 'Abierto ahora'); // madrugada del domingo
  assert.equal(at('2026-11-29T03:00:00-03:00'), 'Volvemos el jueves a las 20');
  assert.equal(at('2026-11-25T12:00:00-03:00'), 'Mañana abrimos a las 20'); // miércoles
  assert.equal(at('2026-11-23T23:30:00-03:00'), 'Volvemos el jueves a las 20'); // lunes
  assert.equal(at('2026-11-27T02:30:00Z'), 'Abierto ahora'); // 23:30 del jueves en BA aunque en UTC ya sea viernes
}
assert.equal(dayKey(now), '2026-11-25');
assert.equal(relativeISO(7, '22:00', now), '2026-12-02T22:00:00-03:00');
assert.equal(relativeISO(37, '21:00', now), '2027-01-01T21:00:00-03:00');

const items = JSON.parse(readFileSync(new URL('../public/data/shows.example.json', import.meta.url), 'utf8'));
for (const it of items) {
  const { offsetDias, hora, ...rest } = it;
  // como el adaptador local: las fotos relativas a public/ se resuelven contra la base ("/")
  const fotos = rest.participantes.flatMap((p: any) => p.fotos);
  fotos.forEach((f: any) => { if (!/^(https?:)?\/\/|^\//.test(f.url)) f.url = '/' + f.url; });
  const r = validateShow({ ...rest, fecha: relativeISO(offsetDias, hora, now) });
  assert.ok(r.ok, r.ok ? '' : r.error);
  assert.equal(r.ok && r.show.participantes.flatMap((p) => p.fotos).length, fotos.length, `${it.id}: se perdieron fotos`);
}
assert.ok(items.length >= 8, 'el JSON de ejemplo tiene que traer shows');
{ // una foto o un link inválido se descartan solos: el show queda
  const p = { ...items[0].participantes[0], fotos: [{ url: 'javascript:alert(1)', alt: 'x' }, { url: '/renders/amp-960.webp', alt: 'ok' }], links: { instagram: 'nope', youtube: 'https://example.com/y' } };
  const r = validateShow({ ...items[0], fecha: '2026-12-01T22:00:00-03:00', participantes: [p] });
  assert.ok(r.ok, 'una foto mala no tiene que tirar el show');
  assert.deepEqual(r.ok && r.show.participantes[0].fotos.map((f) => f.alt), ['ok']);
  assert.deepEqual(r.ok && Object.keys(r.show.participantes[0].links ?? {}), ['youtube']);
}
const base = { ...items[0], fecha: '2026-12-01T22:00:00-03:00' };
const ok = validateShow(base);
assert.ok(ok.ok);
assert.equal(validateShow({ ...base, fecha: '2026-12-01 22:00' }).ok, false, 'fecha sin zona');
assert.equal(validateShow({ ...base, tipo: 'circo' }).ok, false, 'tipo desconocido');
assert.equal(validateShow({ ...base, participantes: [] }).ok, false, 'sin participantes');
assert.equal(validateShow({ ...base, entrada: { precio: -1, estado: 'gratis' } }).ok, false, 'precio negativo');

if (ok.ok) {
  const ics = toICS({ ...ok.show, titulo: 'A, B; C' }, 'Carlos Casares 970, Castelar', now);
  assert.match(ics, /DTSTART:20261202T010000Z/);
  assert.match(ics, /SUMMARY:A\\, B\\; C en Whiskey/);
  assert.ok(ics.includes('\r\n'));
}
console.log('agenda: ok');
