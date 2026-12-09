// Self-check de la política de la luz (función pura). El comportamiento en el navegador lo cubre tests/light.spec.ts.
// Uso: npm run check:stagelight
import assert from 'node:assert/strict';
import { lightPolicy, movesLight, AUTO_FOCUS } from '../src/scene/lightPolicy.ts';

const STEPS = ['inicio', 'la-casa', 'agenda', 'carta', 'galeria', 'opiniones', 'faq', 'reservar', 'datos'];

for (const id of STEPS) {
  const t = lightPolicy('touch', id);
  assert.equal(t.followPointer, false, `touch/${id}: la mira no sigue al dedo`);
  assert.equal(t.controlFocus, false, `touch/${id}: ningún control mueve el haz`);
  assert.equal(t.rest, null, `touch/${id}: sin reposo sobre controles`);
  assert.equal(!!t.auto, id === 'reservar', `touch/${id}: enfoque automático solo en el paso final de reserva`);

  const d = lightPolicy('mouse', id);
  assert.equal(d.followPointer, true, `mouse/${id}: la mira sigue al mouse`);
  assert.equal(d.controlFocus, true, `mouse/${id}: hover y foco mueven el haz`);
  assert.equal(d.auto, null, `mouse/${id}: sin enfoque automático`);
  assert.equal(d.rest, id === 'datos' ? '[data-light-rest]' : null);
}
assert.deepEqual(Object.keys(AUTO_FOCUS), ['reservar'], 'AUTO_FOCUS cambió: actualizá este check y tests/light.spec.ts');
assert.match(AUTO_FOCUS.reservar.main, /btn:not\(\.btn--sec\)/, 'el centro va sobre "Reservar mesa", no sobre la consulta');
assert.match(AUTO_FOCUS.reservar.block, /cta__ctas/, 'el pozo abarca los dos botones');

for (const pointerType of ['touch', 'pen', '', undefined]) assert.equal(movesLight({ pointerType }), false, `un puntero "${pointerType}" no mueve la luz`);
assert.equal(movesLight({ pointerType: 'mouse' }), true);
console.log('stageLight OK');
