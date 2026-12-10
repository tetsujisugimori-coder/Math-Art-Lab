import assert from 'node:assert/strict';
import test from 'node:test';
import { works } from '../ukiyoe/catalog.mjs';
import { printEffects, printPresets } from './print/effects.mjs';
import { checkedCurve, curveShape, formulaTypes, newProject, validateProject, viewAt } from './project.mjs';

function defaultCurve(kind, overrides = {}) {
  const defaults = Object.fromEntries(formulaTypes[kind].fields.map(([id, , value]) => [id, value]));
  return checkedCurve(kind, { ...defaults, color: '#9f3e31', width: 2, ...overrides });
}

for (const kind of Object.keys(formulaTypes)) {
  test(`${kind} samples finite coordinates and accepts the default hexadecimal colour`, () => {
    const generated = curveShape(defaultCurve(kind));
    assert.ok(generated.points.length >= 2);
    assert.ok(generated.points.every(point => point.every(Number.isFinite)));
  });
}

test('domain and numeric coefficients are checked before sampling', () => {
  assert.throws(() => defaultCurve('sine', { x0: 440, x1: 440 }), RangeError);
  assert.throws(() => defaultCurve('quadratic', { a: Infinity }), RangeError);
  assert.throws(() => defaultCurve('ellipse', { rx: 0 }), RangeError);
  assert.throws(() => defaultCurve('sine', { color: 'expression()' }), RangeError);
  const curve = defaultCurve('sine');
  const points = curveShape(curve).points;
  assert.deepEqual(points[0], [curve.x0, curve.c]);
  assert.equal(points.at(-1)[0], curve.x1);
});

test('project JSON round-trip and camera track interpolation', () => {
  const project = newProject(works[0], printPresets[0].id);
  project.added.push(defaultCurve('sine'));
  project.keyed = true;
  project.easing = 'smooth';
  project.keyframes[1].x = 20;
  const copy = validateProject(JSON.parse(JSON.stringify(project)), works, printPresets, printEffects);
  assert.deepEqual(copy, project);
  assert.equal(viewAt(copy, .25).x, 3.125);
  copy.easing = 'hold';
  assert.equal(viewAt(copy, .9).x, 0);
  assert.equal(viewAt(copy, 1).x, 20);
  copy.keyframes[1].time = 0;
  assert.throws(() => validateProject(copy, works, printPresets, printEffects), RangeError);
});
