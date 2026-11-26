// Self-check de la lógica pura de la agenda: `npm run check:agenda` (Node 22.18+ corre TypeScript directo).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateShow, relativeISO, dayKey, toICS } from '../src/agenda/core.ts';

const now = new Date('2026-11-25T23:30:00-03:00'); // de noche en BA: en UTC ya es otro día
assert.equal(dayKey(now), '2026-11-25');
assert.equal(relativeISO(7, '22:00', now), '2026-12-02T22:00:00-03:00');
assert.equal(relativeISO(37, '21:00', now), '2027-01-01T21:00:00-03:00');

const items = JSON.parse(readFileSync(new URL('../public/data/shows.example.json', import.meta.url), 'utf8'));
for (const it of items) {
  const { offsetDias, hora, ...rest } = it;
  const r = validateShow({ ...rest, fecha: relativeISO(offsetDias, hora, now) });
  assert.ok(r.ok, r.ok ? '' : r.error);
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
